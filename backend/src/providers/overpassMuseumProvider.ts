/**
 * Overpass API provider for museum discovery.
 * Replaces Google Places for museum search and nearby discovery.
 *
 * Endpoint: https://overpass-api.de/api/interpreter  (public, no key required)
 * Attribution: © OpenStreetMap contributors (ODbL)
 */
import axios, { AxiosError } from 'axios'
import { env } from '../config/env'
import type { MuseumDataProvider } from './museumProvider'
import type { Museum } from '../utils/normalizeMuseum'
import { normalizeOsmMuseum, haversineMeters, type OsmElement } from '../utils/normalizeOsmMuseum'
import { enrichMuseum } from '../services/museumEnrichmentService'
import { SimpleCache, roundCoord } from '../utils/simpleCache'
import { mapConcurrent } from '../utils/concurrency'

const OVERPASS_URL = env.overpassApiUrl
const USER_AGENT = 'MUSE-SIH2026/1.0 (museum-ticketing-platform)'
const TIMEOUT_MS = 8_000
const MAX_LIMIT = 30

// Public Overpass API mirrors — tried in order on 429/503/504
// Primary: overpass-api.de | Fallbacks: lz4, z, kumi.systems, overpass.private.coffee
const OVERPASS_ENDPOINTS = [
    OVERPASS_URL,
    'https://lz4.overpass-api.de/api/interpreter',
    'https://z.overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://overpass.private.coffee/api/interpreter',
]

// 10-minute in-memory cache for searches
const nearbyCache = new SimpleCache<Museum[]>(10)
const searchCache = new SimpleCache<Museum[]>(10)
// 24-hour cache for details to prevent constant enrichment during chat
const detailCache = new SimpleCache<Museum>(24 * 60)

// ─── Overpass QL builders ─────────────────────────────

function nearbyQuery(lat: number, lng: number, radiusMeters: number): string {
    return `[out:json][timeout:15];
(
  node["tourism"="museum"](around:${radiusMeters},${lat},${lng});
  way["tourism"="museum"](around:${radiusMeters},${lat},${lng});
  relation["tourism"="museum"](around:${radiusMeters},${lat},${lng});
);
out center tags;`
}

function detailNodeQuery(osmType: 'node' | 'way' | 'relation', osmId: string): string {
    return `[out:json][timeout:10];
${osmType}(${osmId});
out center tags;`
}

// ─── Raw Overpass fetch ───────────────────────────────

interface OverpassResponse {
    elements: OsmElement[]
}

async function fetchOverpass(query: string): Promise<OsmElement[]> {
    // Fire up to 3 endpoints concurrently. This prevents the cumulative 60s timeout 
    // that causes the frontend proxy to return 500 when all public Overpass instances are slow.
    const concurrentEndpoints = OVERPASS_ENDPOINTS.slice(0, 3)
    
    const fetchPromises = concurrentEndpoints.map(async (endpoint) => {
        const res = await axios.post<OverpassResponse>(
            endpoint,
            `data=${encodeURIComponent(query)}`,
            {
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                    'User-Agent': USER_AGENT,
                },
                timeout: TIMEOUT_MS, // 12 seconds max per request
            }
        )
        if (endpoint !== OVERPASS_URL) {
            console.log(`[MUSE Overpass] Used fallback endpoint: ${endpoint}`)
        }
        return res.data.elements ?? []
    })

    try {
        // Promise.any resolves as soon as ANY endpoint succeeds.
        // It rejects only if ALL endpoints fail.
        return await Promise.any(fetchPromises)
    } catch (aggregateErr) {
        console.error('[MUSE Overpass] All selected endpoints failed.')
        if (aggregateErr instanceof AggregateError) {
            for (const err of aggregateErr.errors) {
                const axErr = err as AxiosError
                console.error(`  - Failed: ${axErr.message} (HTTP ${axErr.response?.status ?? 'no-response'})`)
            }
        }
        const e = new Error('OPENSTREETMAP_PROVIDER_UNAVAILABLE') as Error & { statusCode?: number }
        e.statusCode = 503
        throw e
    }
}

// ─── Post-processing helpers ──────────────────────────

/** Sort by distance, cap at limit, enrich from Supabase + Wikipedia */
async function processElements(
    elements: OsmElement[],
    userLat: number | undefined,
    userLng: number | undefined,
    limit: number
): Promise<Museum[]> {
    const normStart = Date.now()
    const museums: Array<Museum & { _dist: number }> = []

    for (const el of elements) {
        try {
            const museum = normalizeOsmMuseum(el, userLat, userLng)
            if (!museum) continue
            museums.push({ ...museum, _dist: museum.distanceMeters ?? Infinity })
        } catch (normErr) {
            console.warn('[MUSE Overpass] Failed to normalize OSM element:', el?.id, (normErr as Error).message)
        }
    }

    // Sort closest first, cap at limit
    museums.sort((a, b) => a._dist - b._dist)
    const sliced = museums.slice(0, Math.min(limit, MAX_LIMIT))
    console.log(`[NORMALIZATION]\ndurationMs=${Date.now() - normStart}`)

    const enrichStart = Date.now()
    // Enrich with Wikipedia, Commons, and Supabase in parallel (concurrency 4)
    // Non-critical: an enrichment error for one museum must never crash the search
    
    const MAX_GLOBAL_ENRICHMENT_MS = 5000;
    
    const enrichPromise = mapConcurrent(sliced, 4, async (museum) => {
        try {
            // We mutate the museum object in place inside enrichMuseum
            await enrichMuseum(museum)
        } catch (enrichErr) {
            console.warn(`[MUSE Enrichment] Enrichment failed for "${museum.name}", returning base record:`, (enrichErr as Error).message)
        }
    });
    
    await Promise.race([
        enrichPromise,
        new Promise<void>(resolve => setTimeout(() => {
            console.warn(`[MUSE Enrichment] Global hard timeout of ${MAX_GLOBAL_ENRICHMENT_MS}ms reached for batch of ${sliced.length} museums. Returning whatever is available.`);
            resolve();
        }, MAX_GLOBAL_ENRICHMENT_MS))
    ]);
    
    // Strip the internal _dist property before returning to frontend
    const finalMuseums = sliced.map(({ _dist: _, ...m }) => m);
    
    console.log(`[ENRICHMENT]\nmuseumCount=${sliced.length}\ndurationMs=${Date.now() - enrichStart}`)
    return finalMuseums
}

// ─── Provider implementation ──────────────────────────

export const overpassMuseumProvider: MuseumDataProvider = {
    async searchNearby(lat, lng, radiusMeters, limit = 12): Promise<Museum[]> {
        const cacheKey = `nearby:${roundCoord(lat)}:${roundCoord(lng)}:${radiusMeters}`
        const cached = nearbyCache.get(cacheKey)
        if (cached) {
            console.log('[MUSE Overpass] Cache HIT:', cacheKey)
            return cached
        }

        console.log(`[MUSE Overpass] Nearby search lat=${lat} lng=${lng} r=${radiusMeters}`)
        const elements = await fetchOverpass(nearbyQuery(lat, lng, radiusMeters))
        const museums = await processElements(elements, lat, lng, limit)

        nearbyCache.set(cacheKey, museums)
        return museums
    },

    async searchText(query, lat, lng, limit = 12): Promise<Museum[]> {
        const cacheKey = `search:${query}:${roundCoord(lat ?? 0)}:${roundCoord(lng ?? 0)}:${limit}`
        const cached = searchCache.get(cacheKey)
        if (cached) {
            console.log('[MUSE Overpass] Cache HIT (search):', cacheKey)
            return cached
        }

        let searchLat = lat
        let searchLng = lng

        // ── If no coordinates, try geocoding the query to extract a city location ──
        if (searchLat === undefined || searchLng === undefined) {
            // Strip generic museum words to extract the geographic part
            const geoHint = query
                .replace(/\bmuseums?\b/gi, '')
                .replace(/\bin\b/gi, '')
                .replace(/\bnear\b/gi, '')
                .trim()

            // Reject overbroad queries with no geographic anchor
            // If the remaining hint is just a country name or very short, refuse
            const broadTerms = ['india', 'world', 'global', 'all', 'everywhere', '']
            if (!geoHint || broadTerms.includes(geoHint.toLowerCase())) {
                console.warn(`[OSM SEARCH] Rejected overbroad query: "${query}" — no geographic context`)
                return [] // Controller returns {museums:[], searchScope:'location_required'}
            }

            const nomStart = Date.now()
            const { nominatimGeocode } = await import('./nominatimGeocodingProvider')
            console.log(`[MUSE Overpass] Geocoding geographic hint: "${geoHint}" (from query: "${query}")`)
            let geoResults: any[] = []
            try {
                geoResults = await nominatimGeocode(geoHint)
                console.log(`[NOMINATIM]\ndurationMs=${Date.now() - nomStart}`)
            } catch (geoErr) {
                console.warn(`[OSM SEARCH] Nominatim geocode failed for hint "${geoHint}":`, (geoErr as Error).message)
                // Geocoding failure should gracefully return empty results rather than throwing 502/503
                return []
            }

            if (!geoResults || geoResults.length === 0) {
                console.warn(`[OSM SEARCH] No geocode result for hint "${geoHint}" from query "${query}"`)
                return []
            }
            searchLat = geoResults[0].latitude
            searchLng = geoResults[0].longitude
            console.log(`[MUSE Overpass] Geocoded "${geoHint}" → lat=${searchLat} lng=${searchLng}`)
        }

        // ── Bounded Overpass query — 15 km radius around resolved location ──
        const radius = 15_000
        console.log(`[MUSE Overpass] Text search "${query}" around lat=${searchLat} lng=${searchLng} r=${radius}`)

        const opStart = Date.now()
        let elements: OsmElement[]
        try {
            elements = await fetchOverpass(nearbyQuery(searchLat!, searchLng!, radius))
            console.log(`[OVERPASS]\ndurationMs=${Date.now() - opStart}`)
        } catch (overpassErr) {
            const e = overpassErr as Error & { statusCode?: number }
            console.error(
                `[OSM SEARCH ERROR] Overpass failed for query="${query}" lat=${searchLat} lng=${searchLng} r=${radius}:`,
                e.message,
                'statusCode:', e.statusCode
            )
            throw overpassErr
        }

        // If the query contains non-generic keywords, boost name matches to the top
        const lowerQuery = query.toLowerCase()
        const nameWords = lowerQuery
            .replace(/\bmuseums?\b/gi, '')
            .replace(/\bin\b/gi, '')
            .replace(/\bnear\b/gi, '')
            .split(/\s+/)
            .filter(w => w.length > 3)

        let source = elements
        if (nameWords.length > 0) {
            const matches: OsmElement[] = []
            const others: OsmElement[] = []
            for (const el of elements) {
                const name = (el.tags?.['name'] ?? el.tags?.['name:en'] ?? '').toLowerCase()
                if (name.length > 0 && nameWords.some(word => name.includes(word))) {
                    matches.push(el)
                } else {
                    others.push(el)
                }
            }
            // If specific matching museums exist, list them first followed by other museums in the city
            source = matches.length > 0 ? [...matches, ...others] : elements
        }

        const museums = await processElements(source, searchLat, searchLng, limit)

        searchCache.set(cacheKey, museums)
        return museums
    },

    getCachedDetail(id: string): Museum | undefined {
        return detailCache.get(id)
    },

    async getDetails(id: string, skipEnrichment = false): Promise<Museum> {
        const cached = detailCache.get(id)
        if (cached) {
            console.log('[MUSE Overpass] Cache HIT (detail):', id)
            return cached
        }

        // Parse: osm:node:123  osm:way:456  osm:relation:789
        const parts = id.split(':')
        if (parts.length !== 3 || parts[0] !== 'osm') {
            const e = new Error('INVALID_OSM_ID') as Error & { statusCode?: number }
            e.statusCode = 400
            throw e
        }

        const osmType = parts[1] as 'node' | 'way' | 'relation'
        const osmId = parts[2]

        if (!['node', 'way', 'relation'].includes(osmType)) {
            const e = new Error('INVALID_OSM_TYPE') as Error & { statusCode?: number }
            e.statusCode = 400
            throw e
        }

        const elements = await fetchOverpass(detailNodeQuery(osmType, osmId))
        if (elements.length === 0) {
            const e = new Error('MUSEUM_NOT_FOUND') as Error & { statusCode?: number }
            e.statusCode = 404
            throw e
        }

        const museum = normalizeOsmMuseum(elements[0])
        if (!museum) {
            const e = new Error('MUSEUM_NOT_FOUND') as Error & { statusCode?: number }
            e.statusCode = 404
            throw e
        }

        // Enrich using the master orchestrator if not skipped
        let enriched = museum
        if (!skipEnrichment) {
            try {
                enriched = await enrichMuseum(museum)
            } catch (enrichErr) {
                console.warn(`[MUSE Enrichment] Enrichment failed for detail "${id}":`, (enrichErr as Error).message)
            }
        }

        detailCache.set(id, enriched)
        return enriched
    },
}
