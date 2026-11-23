/**
 * Geoapify Places API provider for museum discovery.
 * Primary provider for museum search, nearby discovery, and place details.
 *
 * Endpoint: https://api.geoapify.com/v2/places
 * Category: entertainment.museum
 */
import axios, { AxiosError } from 'axios'
import { env } from '../config/env'
import type { MuseumDataProvider } from './museumProvider'
import type { Museum } from '../utils/normalizeMuseum'
import { haversineMeters } from '../utils/normalizeOsmMuseum'
import { enrichMuseum } from '../services/museumEnrichmentService'
import { SimpleCache, roundCoord } from '../utils/simpleCache'
import { mapConcurrent } from '../utils/concurrency'
import { nominatimGeocode } from './nominatimGeocodingProvider'

const GEOAPIFY_PLACES_URL = 'https://api.geoapify.com/v2/places'
const GEOAPIFY_DETAILS_URL = 'https://api.geoapify.com/v2/place-details'
const TIMEOUT_MS = 6_000
const MAX_LIMIT = 30

// 10-minute in-memory cache for search & nearby
const nearbyCache = new SimpleCache<Museum[]>(10)
const searchCache = new SimpleCache<Museum[]>(10)
// 24-hour cache for details to prevent redundant enrichment
const detailCache = new SimpleCache<Museum>(24 * 60)

// ─── Geoapify Response Interfaces ─────────────────────

export interface GeoapifyFeature {
    type: 'Feature'
    properties: {
        place_id: string
        name?: string
        formatted?: string
        address_line1?: string
        address_line2?: string
        street?: string
        housenumber?: string
        suburb?: string
        district?: string
        city?: string
        state?: string
        postcode?: string
        country?: string
        country_code?: string
        lat: number
        lon: number
        categories?: string[]
        details?: string[]
        datasource?: {
            sourcename?: string
            attribution?: string
            license?: string
            url?: string
            raw?: Record<string, any>
        }
        website?: string
        contact?: {
            phone?: string
            email?: string
        }
        opening_hours?: string
        distance?: number
        wiki_and_media?: {
            wikidata?: string
            wikipedia?: string
            wikimedia_commons?: string
        }
        description?: string
    }
    geometry: {
        type: 'Point'
        coordinates: [number, number] // [lon, lat]
    }
}

interface GeoapifyPlacesResponse {
    type: 'FeatureCollection'
    features: GeoapifyFeature[]
}

interface GeoapifyPlaceDetailsResponse {
    type: 'FeatureCollection'
    features: GeoapifyFeature[]
}

// ─── Geoapify Normalizer ──────────────────────────────

const CATEGORY_MAP: Record<string, string> = {
    'entertainment.museum': 'Museum',
    'entertainment.museum.art': 'Art Museum',
    'entertainment.museum.history': 'History Museum',
    'entertainment.museum.science': 'Science Museum',
    'entertainment.museum.technology': 'Technology Museum',
    'entertainment.museum.military': 'Military Museum',
    'entertainment.museum.transport': 'Transport Museum',
    'entertainment.museum.natural_history': 'Natural History Museum',
    'entertainment.museum.children': "Children's Museum",
    'entertainment.culture.gallery': 'Art Gallery',
    'heritage': 'Heritage Site',
    'tourism.attraction': 'Tourist Attraction',
}

function buildCategories(rawCategories?: string[]): string[] {
    if (!rawCategories || rawCategories.length === 0) return ['Museum']
    const matched: string[] = []
    for (const cat of rawCategories) {
        if (CATEGORY_MAP[cat]) {
            matched.push(CATEGORY_MAP[cat])
        }
    }
    if (matched.length === 0) matched.push('Museum')
    return [...new Set(matched)].slice(0, 5)
}

function normalizeGeoapifyFeature(
    feature: GeoapifyFeature,
    userLat?: number,
    userLng?: number
): Museum | null {
    const props = feature.properties
    if (!props || !props.place_id) return null

    const name = props.name || props.address_line1
    if (!name || name.trim().length === 0) return null

    const lat = props.lat ?? feature.geometry?.coordinates?.[1]
    const lng = props.lon ?? feature.geometry?.coordinates?.[0]
    if (lat === undefined || lng === undefined) return null

    const distanceMeters = props.distance !== undefined
        ? Math.round(props.distance)
        : (userLat !== undefined && userLng !== undefined ? Math.round(haversineMeters(userLat, userLng, lat, lng)) : undefined)

    const distanceKm = distanceMeters !== undefined ? Math.round((distanceMeters / 1000) * 10) / 10 : undefined

    // Stable ID: prefer geoapify:<place_id>
    const id = props.place_id.startsWith('geoapify:') ? props.place_id : `geoapify:${props.place_id}`

    // Extract OSM ID if available in raw datasource
    const rawOsmId = props.datasource?.raw?.osm_id
    const rawOsmType = props.datasource?.raw?.osm_type || 'node'
    const osmTypeStr = rawOsmType === 'w' ? 'way' : rawOsmType === 'r' ? 'relation' : 'node'
    const osmId = rawOsmId ? `osm:${osmTypeStr}:${rawOsmId}` : undefined

    const photos: string[] = []
    const wmc = props.wiki_and_media?.wikimedia_commons || props.datasource?.raw?.wikimedia_commons
    if (wmc && typeof wmc === 'string' && wmc.startsWith('File:')) {
        const fileName = encodeURIComponent(wmc.replace('File:', ''))
        photos.push(`https://commons.wikimedia.org/wiki/Special:FilePath/${fileName}?width=800`)
    }

    return {
        id,
        name: name.trim(),
        description: props.description || props.datasource?.raw?.description || undefined,
        location: {
            latitude: lat,
            longitude: lng,
            address: props.formatted || props.address_line2 || undefined,
            city: props.city || props.district || props.state || undefined,
            country: props.country || undefined,
        },
        distanceMeters,
        distanceKm,
        photos,
        categories: buildCategories(props.categories),
        openingHours: props.opening_hours ? { weekdayText: [props.opening_hours] } : undefined,
        website: props.website || props.datasource?.raw?.website || undefined,
        phone: props.contact?.phone || props.datasource?.raw?.phone || undefined,
        source: 'supabase',
        osmId,
    }
}

// ─── Post-processing & Enrichment ─────────────────────

async function processFeatures(
    features: GeoapifyFeature[],
    userLat: number | undefined,
    userLng: number | undefined,
    limit: number
): Promise<Museum[]> {
    const normStart = Date.now()
    const museums: Array<Museum & { _dist: number }> = []

    for (const f of features) {
        try {
            const museum = normalizeGeoapifyFeature(f, userLat, userLng)
            if (!museum) continue
            museums.push({ ...museum, _dist: museum.distanceMeters ?? Infinity })
        } catch (normErr) {
            console.warn('[MUSE Geoapify] Failed to normalize feature:', f?.properties?.place_id, (normErr as Error).message)
        }
    }

    // Sort closest first, cap at limit
    museums.sort((a, b) => a._dist - b._dist)
    const sliced = museums.slice(0, Math.min(limit, MAX_LIMIT))
    console.log(`[NORMALIZATION]\ndurationMs=${Date.now() - normStart}`)

    const enrichStart = Date.now()
    const MAX_GLOBAL_ENRICHMENT_MS = 5000

    const enrichPromise = mapConcurrent(sliced, 4, async (museum) => {
        try {
            await enrichMuseum(museum)
        } catch (enrichErr) {
            console.warn(`[MUSE Enrichment] Enrichment failed for "${museum.name}", returning base record:`, (enrichErr as Error).message)
        }
    })

    await Promise.race([
        enrichPromise,
        new Promise<void>(resolve => setTimeout(() => {
            console.warn(`[MUSE Enrichment] Global hard timeout of ${MAX_GLOBAL_ENRICHMENT_MS}ms reached for batch of ${sliced.length} museums. Returning whatever is available.`)
            resolve()
        }, MAX_GLOBAL_ENRICHMENT_MS)),
    ])

    const finalMuseums = sliced.map(({ _dist: _, ...m }) => m)
    console.log(`[ENRICHMENT]\nmuseumCount=${sliced.length}\ndurationMs=${Date.now() - enrichStart}`)
    return finalMuseums
}

// ─── Provider implementation ──────────────────────────

export const geoapifyMuseumProvider: MuseumDataProvider & {
    isConfigured: () => boolean
} = {
    isConfigured(): boolean {
        return Boolean(env.geoapifyApiKey && env.geoapifyApiKey.length > 0)
    },

    getCachedDetail(id: string): Museum | undefined {
        return detailCache.get(id)
    },

    async searchNearby(lat: number, lng: number, radiusMeters: number, limit = 12): Promise<Museum[]> {
        if (!this.isConfigured()) {
            const err = new Error('GEOAPIFY_NOT_CONFIGURED') as Error & { statusCode?: number }
            err.statusCode = 503
            throw err
        }

        const cacheKey = `nearby:${roundCoord(lat)}:${roundCoord(lng)}:${radiusMeters}`
        const cached = nearbyCache.get(cacheKey)
        if (cached) {
            console.log('[MUSE Geoapify] Cache HIT (nearby):', cacheKey)
            return cached
        }

        const start = Date.now()
        console.log(`[MUSE Geoapify] Search nearby: lat=${lat} lng=${lng} radius=${radiusMeters} limit=${limit}`)

        try {
            const res = await axios.get<GeoapifyPlacesResponse>(GEOAPIFY_PLACES_URL, {
                params: {
                    categories: 'entertainment.museum',
                    filter: `circle:${lng},${lat},${radiusMeters}`,
                    bias: `proximity:${lng},${lat}`,
                    limit: Math.min(limit, MAX_LIMIT),
                    apiKey: env.geoapifyApiKey,
                    lang: 'en',
                },
                timeout: TIMEOUT_MS,
            })

            const features = res.data?.features ?? []
            console.log(`[MUSE Geoapify] Success: results=${features.length} durationMs=${Date.now() - start}`)

            const museums = await processFeatures(features, lat, lng, limit)
            nearbyCache.set(cacheKey, museums)
            return museums
        } catch (err) {
            const axErr = err as AxiosError
            console.error(`[MUSE Geoapify] Failure: status=${axErr.response?.status ?? 'timeout/network'} durationMs=${Date.now() - start} msg=${axErr.message}`)
            throw err
        }
    },

    async searchText(query: string, lat?: number, lng?: number, limit = 12): Promise<Museum[]> {
        if (!this.isConfigured()) {
            const err = new Error('GEOAPIFY_NOT_CONFIGURED') as Error & { statusCode?: number }
            err.statusCode = 503
            throw err
        }

        const cacheKey = `search:${query.toLowerCase().trim()}:${roundCoord(lat ?? 0)}:${roundCoord(lng ?? 0)}:${limit}`
        const cached = searchCache.get(cacheKey)
        if (cached) {
            console.log('[MUSE Geoapify] Cache HIT (search):', cacheKey)
            return cached
        }

        let searchLat = lat
        let searchLng = lng

        // ── If coordinates not supplied, resolve via Nominatim confidence geocoding ──
        if (searchLat === undefined || searchLng === undefined) {
            const geoHint = query
                .replace(/\bmuseums?\b/gi, '')
                .replace(/\bin\b/gi, '')
                .replace(/\bnear\b/gi, '')
                .trim()

            const broadTerms = ['india', 'world', 'global', 'all', 'everywhere', '']
            if (!geoHint || broadTerms.includes(geoHint.toLowerCase())) {
                console.warn(`[MUSE Geoapify] Rejected overbroad query: "${query}" — no geographic context`)
                return []
            }

            const nomStart = Date.now()
            console.log(`[MUSE Geoapify] Geocoding geographic hint: "${geoHint}" (from query: "${query}")`)
            let geoResults: any[] = []
            try {
                geoResults = await nominatimGeocode(geoHint)
                console.log(`[NOMINATIM]\ndurationMs=${Date.now() - nomStart}`)
            } catch (geoErr) {
                console.warn(`[MUSE Geoapify] Nominatim geocode failed for "${geoHint}":`, (geoErr as Error).message)
                return []
            }

            if (!geoResults || geoResults.length === 0) {
                console.warn(`[MUSE Geoapify] No confident geocode result for hint "${geoHint}" from query "${query}"`)
                return []
            }

            searchLat = geoResults[0].latitude
            searchLng = geoResults[0].longitude
            console.log(`[MUSE Geoapify] Geocoded "${geoHint}" → lat=${searchLat} lng=${searchLng}`)
        }

        const radiusMeters = 15_000
        const start = Date.now()
        console.log(`[MUSE Geoapify] Text search "${query}" around lat=${searchLat} lng=${searchLng} r=${radiusMeters}`)

        try {
            const res = await axios.get<GeoapifyPlacesResponse>(GEOAPIFY_PLACES_URL, {
                params: {
                    categories: 'entertainment.museum',
                    filter: `circle:${searchLng},${searchLat},${radiusMeters}`,
                    bias: `proximity:${searchLng},${searchLat}`,
                    limit: Math.min(limit, MAX_LIMIT),
                    apiKey: env.geoapifyApiKey,
                    lang: 'en',
                },
                timeout: TIMEOUT_MS,
            })

            const features = res.data?.features ?? []
            console.log(`[MUSE Geoapify] Success: results=${features.length} durationMs=${Date.now() - start}`)

            // If specific keywords exist in query, sort matches to top
            const lowerQuery = query.toLowerCase()
            const nameWords = lowerQuery
                .replace(/\bmuseums?\b/gi, '')
                .replace(/\bin\b/gi, '')
                .replace(/\bnear\b/gi, '')
                .split(/\s+/)
                .filter(w => w.length > 3)

            let source = features
            if (nameWords.length > 0) {
                const matches: GeoapifyFeature[] = []
                const others: GeoapifyFeature[] = []
                for (const f of features) {
                    const name = (f.properties?.name || f.properties?.address_line1 || '').toLowerCase()
                    if (name.length > 0 && nameWords.some(word => name.includes(word))) {
                        matches.push(f)
                    } else {
                        others.push(f)
                    }
                }
                source = matches.length > 0 ? [...matches, ...others] : features
            }

            const museums = await processFeatures(source, searchLat, searchLng, limit)
            searchCache.set(cacheKey, museums)
            return museums
        } catch (err) {
            const axErr = err as AxiosError
            console.error(`[MUSE Geoapify] Failure: status=${axErr.response?.status ?? 'timeout/network'} durationMs=${Date.now() - start} msg=${axErr.message}`)
            throw err
        }
    },

    async getDetails(id: string, skipEnrichment = false): Promise<Museum> {
        const cached = detailCache.get(id)
        if (cached) {
            console.log('[MUSE Geoapify] Cache HIT (detail):', id)
            return cached
        }

        if (!this.isConfigured()) {
            const err = new Error('GEOAPIFY_NOT_CONFIGURED') as Error & { statusCode?: number }
            err.statusCode = 503
            throw err
        }

        const rawPlaceId = id.replace(/^geoapify:/, '')
        const start = Date.now()
        console.log(`[MUSE Geoapify] Get details for placeId: ${rawPlaceId}`)

        try {
            const res = await axios.get<GeoapifyPlaceDetailsResponse>(GEOAPIFY_DETAILS_URL, {
                params: {
                    id: rawPlaceId,
                    apiKey: env.geoapifyApiKey,
                    lang: 'en',
                },
                timeout: TIMEOUT_MS,
            })

            const feature = res.data?.features?.[0]
            if (!feature) {
                const e = new Error('MUSEUM_NOT_FOUND') as Error & { statusCode?: number }
                e.statusCode = 404
                throw e
            }

            const museum = normalizeGeoapifyFeature(feature)
            if (!museum) {
                const e = new Error('MUSEUM_NOT_FOUND') as Error & { statusCode?: number }
                e.statusCode = 404
                throw e
            }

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
        } catch (err) {
            const axErr = err as AxiosError
            console.error(`[MUSE Geoapify] Detail failure: status=${axErr.response?.status ?? 'error'} durationMs=${Date.now() - start}`)
            throw err
        }
    },
}
