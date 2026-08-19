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
import { getMuseumEnrichment } from '../services/museumEnrichmentService'
import { mergeWithEnrichment } from '../utils/normalizeMuseum'
import { SimpleCache, roundCoord } from '../utils/simpleCache'
import { enrichMuseumWithWikipedia } from './wikipediaProvider'

const OVERPASS_URL = env.overpassApiUrl
const USER_AGENT = 'MUSE-SIH2026/1.0 (museum-ticketing-platform)'
const TIMEOUT_MS = 30_000
const MAX_LIMIT = 30

// Public Overpass API mirrors — tried in order on 429/503/504
// Primary: overpass-api.de  |  Fallbacks: kumi.systems, overpass.private.coffee
const OVERPASS_ENDPOINTS = [
    OVERPASS_URL,
    'https://overpass.kumi.systems/api/interpreter',
    'https://overpass.private.coffee/api/interpreter',
]

// 10-minute in-memory cache — keeps public OSM servers happy
const nearbyCache = new SimpleCache<Museum[]>(10)
const searchCache = new SimpleCache<Museum[]>(10)
const detailCache = new SimpleCache<Museum>(10)

// ─── Overpass QL builders ─────────────────────────────

function nearbyQuery(lat: number, lng: number, radiusMeters: number): string {
    return `[out:json][timeout:25];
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
    let lastError: Error | null = null

    for (const endpoint of OVERPASS_ENDPOINTS) {
        try {
            const res = await axios.post<OverpassResponse>(
                endpoint,
                `data=${encodeURIComponent(query)}`,
                {
                    headers: {
                        'Content-Type': 'application/x-www-form-urlencoded',
                        'User-Agent': USER_AGENT,
                    },
                    timeout: TIMEOUT_MS,
                }
            )
            if (endpoint !== OVERPASS_URL) {
                console.log(`[MUSE Overpass] Used fallback endpoint: ${endpoint}`)
            }
            return res.data.elements ?? []
        } catch (err) {
            const axErr = err as AxiosError
            const status = axErr.response?.status
            console.error(`[MUSE Overpass] ${endpoint} failed: ${axErr.message} — HTTP ${status ?? 'no-response'}`)

            // Only retry on server-side transient errors (429, 503, 504)
            // For 400 Bad Request (malformed QL) — don't retry, fail immediately
            if (status === 400 || status === 401 || status === 403) {
                const e = new Error('OPENSTREETMAP_PROVIDER_UNAVAILABLE') as Error & { statusCode?: number }
                e.statusCode = status
                throw e
            }
            lastError = err as Error
        }
    }

    // All endpoints failed
    console.error('[MUSE Overpass] All endpoints failed. Last error:', lastError?.message)
    const e = new Error('OPENSTREETMAP_PROVIDER_UNAVAILABLE') as Error & { statusCode?: number }
    e.statusCode = 503
    throw e
}

// ─── Post-processing helpers ──────────────────────────

/** Sort by distance, cap at limit, enrich from Supabase + Wikipedia */
async function processElements(
    elements: OsmElement[],
    userLat: number,
    userLng: number,
    limit: number
): Promise<Museum[]> {
    const museums: Array<Museum & { _dist: number }> = []

    for (const el of elements) {
        const museum = normalizeOsmMuseum(el, userLat, userLng)
        if (!museum) continue
        museums.push({ ...museum, _dist: museum.distanceMeters ?? Infinity })
    }

    // Sort closest first, cap at limit
    museums.sort((a, b) => a._dist - b._dist)
    const sliced = museums.slice(0, Math.min(limit, MAX_LIMIT))

    // Enrich from Supabase + Wikipedia (both non-fatal)
    return Promise.all(
        sliced.map(async ({ _dist: _, ...museum }) => {
            let enriched: Museum = museum

            // 1. Supabase enrichment (ticket prices, curated description)
            try {
                const supabaseEnrichment = await getMuseumEnrichment(museum.id)
                if (supabaseEnrichment) enriched = mergeWithEnrichment(enriched, supabaseEnrichment)
            } catch {
                // Non-fatal
            }

            // 2. Wikipedia enrichment (description + image fallback)
            try {
                const wiki = await enrichMuseumWithWikipedia(
                    museum.name,
                    museum.location.city,
                    museum.location.country
                )
                if (wiki) {
                    enriched = {
                        ...enriched,
                        // Use Wikipedia description only if OSM + Supabase have none
                        description: enriched.description ?? wiki.extract,
                        // Use Wikipedia thumbnail only if OSM has no photos
                        photos: enriched.photos.length > 0
                            ? enriched.photos
                            : wiki.thumbnailUrl ? [wiki.thumbnailUrl] : [],
                        wikipedia: wiki,
                    }
                }
            } catch {
                // Non-fatal — Wikipedia enrichment is optional
            }

            return enriched
        })
    )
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

            const { nominatimGeocode } = await import('./nominatimGeocodingProvider')
            console.log(`[MUSE Overpass] Geocoding geographic hint: "${geoHint}" (from query: "${query}")`)
            let geoResults
            try {
                geoResults = await nominatimGeocode(geoHint)
            } catch (geoErr) {
                console.error(`[OSM SEARCH ERROR] Nominatim failed for hint "${geoHint}":`, (geoErr as Error).message)
                throw geoErr
            }

            if (geoResults.length === 0) {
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

        let elements: OsmElement[]
        try {
            elements = await fetchOverpass(nearbyQuery(searchLat, searchLng, radius))
        } catch (overpassErr) {
            const e = overpassErr as Error & { statusCode?: number }
            console.error(
                `[OSM SEARCH ERROR] Overpass failed for query="${query}" lat=${searchLat} lng=${searchLng} r=${radius}:`,
                e.message,
                'statusCode:', e.statusCode
            )
            throw overpassErr
        }

        // Filter by name match only if query has a specific name fragment
        const lowerQuery = query.toLowerCase()
        const nameWords = lowerQuery
            .replace(/\bmuseums?\b/gi, '')
            .replace(/\bin\b/gi, '')
            .split(/\s+/)
            .filter(w => w.length > 3)

        const filtered = nameWords.length > 0
            ? elements.filter(el => {
                const name = (el.tags['name'] ?? '').toLowerCase()
                return name.length > 0 && nameWords.some(word => name.includes(word))
            })
            : elements

        const source = filtered.length > 0 ? filtered : elements
        const museums = await processElements(source, searchLat, searchLng, limit)

        searchCache.set(cacheKey, museums)
        return museums
    },

    async getDetails(id: string): Promise<Museum> {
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

        // Enrich from Supabase
        const enrichment = await getMuseumEnrichment(id)
        let enriched = mergeWithEnrichment(museum, enrichment)

        // Enrich from Wikipedia (non-fatal)
        try {
            const wiki = await enrichMuseumWithWikipedia(
                museum.name,
                museum.location.city,
                museum.location.country
            )
            if (wiki) {
                enriched = {
                    ...enriched,
                    description: enriched.description ?? wiki.extract,
                    photos: enriched.photos.length > 0
                        ? enriched.photos
                        : wiki.thumbnailUrl ? [wiki.thumbnailUrl] : [],
                    wikipedia: wiki,
                }
            }
        } catch {
            // Non-fatal
        }

        detailCache.set(id, enriched)
        return enriched
    },
}
