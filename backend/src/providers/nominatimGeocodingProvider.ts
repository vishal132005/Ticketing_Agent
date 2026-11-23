/**
 * Nominatim geocoding provider.
 * Replaces Google Geocoding for forward/reverse geocoding.
 *
 * Endpoint: https://nominatim.openstreetmap.org  (public, no key required)
 * Attribution: © OpenStreetMap contributors (ODbL)
 *
 * Usage policy: https://operations.osmfoundation.org/policies/nominatim/
 * - No aggressive/bulk requests
 * - Identify application via User-Agent
 * - Cache results
 */
import axios, { AxiosError } from 'axios'
import { env } from '../config/env'
import { SimpleCache, roundCoord } from '../utils/simpleCache'

const BASE_URL = env.nominatimBaseUrl
// OSM Nominatim Usage Policy: https://operations.osmfoundation.org/policies/nominatim/
// Requires identifying User-Agent string and prohibits high-frequency requests.
const USER_AGENT = 'MUSE-SIH2026/1.0 (contact: info@muse-sih2026.app; github.com/muse-sih2026)'
const TIMEOUT_MS = 6_000

// Dedicated axios instance — overrides axios's default User-Agent at the instance level
// This is necessary because Nominatim returns 403 for the default axios/1.x agent.
const nominatimAxios = axios.create({
    baseURL: BASE_URL,
    timeout: TIMEOUT_MS,
    headers: {
        'User-Agent': USER_AGENT,
        'Accept': 'application/json',
        'Accept-Language': 'en',
        'Referer': 'https://muse-sih2026.app',
    },
})

// Shared caches — 10 minute TTL
const geocodeCache = new SimpleCache<GeocodeResult[]>(10)
const reverseCache = new SimpleCache<GeocodeResult | null>(10)

export interface GeocodeResult {
    placeId: string
    name: string
    address: string
    latitude: number
    longitude: number
    city?: string
    country?: string
    countryCode?: string
}

// ─── Nominatim response shapes ────────────────────────

interface NominatimSearchResult {
    place_id: number
    display_name: string
    lat: string
    lon: string
    address?: NominatimAddress
    name?: string
    class?: string
    type?: string
    importance?: number
    place_rank?: number
}

interface NominatimReverseResult {
    place_id: number
    display_name: string
    lat: string
    lon: string
    address?: NominatimAddress
}

interface NominatimAddress {
    city?: string
    town?: string
    village?: string
    county?: string
    state?: string
    country?: string
    country_code?: string
    postcode?: string
}

// ─── Internal helpers ─────────────────────────────────

function extractCity(addr?: NominatimAddress): string | undefined {
    return addr?.city ?? addr?.town ?? addr?.village ?? addr?.county
}

function calculateConfidence(r: NominatimSearchResult, query: string): number {
    const rawImportance = r.importance ?? 0
    let score = rawImportance

    const type = (r.type ?? '').toLowerCase()
    const placeClass = (r.class ?? '').toLowerCase()

    // Type / Administrative weights
    if (['city', 'metropolis', 'municipality'].includes(type)) {
        score += 0.35
    } else if (type === 'town') {
        score += 0.20
    } else if (type === 'administrative' || placeClass === 'boundary') {
        score += 0.25
    } else if (['state', 'country', 'county'].includes(type)) {
        score += 0.15
    } else if (['hamlet', 'isolated_dwelling', 'locality', 'suburb', 'building', 'highway'].includes(type)) {
        score -= 0.15
    }

    // Name match bonus
    const queryNorm = query.toLowerCase().trim()
    const nameNorm = (r.name ?? r.display_name.split(',')[0] ?? '').toLowerCase().trim()
    if (nameNorm === queryNorm) {
        score += 0.25
    } else if (nameNorm.startsWith(queryNorm)) {
        score += 0.15
    }

    return score
}

function normalizeSearchResult(r: NominatimSearchResult): GeocodeResult {
    const city = extractCity(r.address)
    return {
        placeId: String(r.place_id),
        name: (r.name ?? r.display_name.split(',')[0]).trim(),
        address: r.display_name,
        latitude: parseFloat(r.lat),
        longitude: parseFloat(r.lon),
        city,
        country: r.address?.country,
        countryCode: r.address?.country_code?.toUpperCase(),
    }
}

function normalizeReverseResult(r: NominatimReverseResult, lat: number, lng: number): GeocodeResult {
    const city = extractCity(r.address)
    return {
        placeId: String(r.place_id),
        name: city ?? r.display_name.split(',')[0].trim(),
        address: r.display_name,
        latitude: lat,
        longitude: lng,
        city,
        country: r.address?.country,
        countryCode: r.address?.country_code?.toUpperCase(),
    }
}

function makeGeocodingError(msg: string, statusCode: number): Error & { statusCode: number } {
    const e = new Error(msg) as Error & { statusCode: number }
    e.statusCode = statusCode
    return e
}

// ─── Public API ───────────────────────────────────────

/**
 * Forward geocoding — text query → coordinates.
 * Includes confidence scoring to reject obscure hamlets for partial/short queries.
 */
export async function nominatimGeocode(query: string): Promise<GeocodeResult[]> {
    const cleanQuery = query.trim()
    const cacheKey = `geocode:${cleanQuery.toLowerCase()}`
    const cached = geocodeCache.get(cacheKey)
    if (cached) {
        console.log('[MUSE Nominatim] Cache HIT (geocode):', cacheKey)
        return cached
    }

    console.log('[MUSE Nominatim] Geocoding:', cleanQuery)
    try {
        const res = await nominatimAxios.get<NominatimSearchResult[]>('/search', {
            params: {
                q: cleanQuery,
                format: 'jsonv2',
                addressdetails: 1,
                extratags: 1,
                limit: 10,
            },
        })

        const rawResults = res.data ?? []
        if (rawResults.length === 0) {
            geocodeCache.set(cacheKey, [])
            return []
        }

        // Rank candidates by composite confidence score
        const scoredResults = rawResults.map(r => ({
            raw: r,
            confidence: calculateConfidence(r, cleanQuery),
        })).sort((a, b) => b.confidence - a.confidence)

        const topCandidate = scoredResults[0]
        const queryLen = cleanQuery.replace(/\bmuseums?\b/gi, '').trim().length

        // For short queries (<= 3 chars, e.g. "Mum", "Nag", "Del"), enforce confidence threshold
        // to prevent obscure low-importance hamlets from hijacking searches
        if (queryLen <= 3) {
            const rawImportance = topCandidate?.raw.importance ?? 0
            const type = (topCandidate?.raw.type ?? '').toLowerCase()
            const isCityOrAdmin = ['city', 'town', 'metropolis', 'administrative', 'state', 'country'].includes(type)

            if (!isCityOrAdmin && (topCandidate?.confidence < 0.45 || rawImportance < 0.35)) {
                console.warn(`[MUSE Nominatim] Rejected ambiguous short query "${cleanQuery}": top match "${topCandidate?.raw.display_name}" (type=${type}, importance=${rawImportance}, confidence=${topCandidate?.confidence.toFixed(2)})`)
                geocodeCache.set(cacheKey, [])
                return []
            }
        }

        const filtered = scoredResults
            .filter(item => item.confidence > 0.1)
            .map(item => normalizeSearchResult(item.raw))

        geocodeCache.set(cacheKey, filtered)
        return filtered
    } catch (err) {
        const axErr = err as AxiosError
        console.error('[MUSE Nominatim] Geocode failed:', axErr.message)
        throw makeGeocodingError('GEOCODING_PROVIDER_UNAVAILABLE', 502)
    }
}

/** Alias used by locationController (mirrors old googleGeocodingProvider API) */
export async function geocodeAddress(query: string): Promise<GeocodeResult[]> {
    return nominatimGeocode(query)
}

/**
 * Reverse geocoding — coordinates → location info.
 */
export async function reverseGeocode(lat: number, lng: number): Promise<GeocodeResult | null> {
    const cacheKey = `reverse:${roundCoord(lat)}:${roundCoord(lng)}`
    if (reverseCache.get(cacheKey) !== undefined) {
        console.log('[MUSE Nominatim] Cache HIT (reverse):', cacheKey)
        return reverseCache.get(cacheKey) ?? null
    }

    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        throw makeGeocodingError('INVALID_COORDINATES', 400)
    }

    console.log('[MUSE Nominatim] Reverse geocode:', lat, lng)
    try {
        const res = await nominatimAxios.get<NominatimReverseResult>('/reverse', {
            params: {
                lat,
                lon: lng,
                format: 'jsonv2',
                addressdetails: 1,
            },
        })

        if (!res.data?.lat) {
            reverseCache.set(cacheKey, null)
            return null
        }

        const result = normalizeReverseResult(res.data, lat, lng)
        reverseCache.set(cacheKey, result)
        return result
    } catch (err) {
        const axErr = err as AxiosError
        if (axErr.response?.status === 400) return null
        console.error('[MUSE Nominatim] Reverse failed:', axErr.message)
        throw makeGeocodingError('GEOCODING_PROVIDER_UNAVAILABLE', 502)
    }
}
