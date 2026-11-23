/**
 * Museum Discovery Service — unified discovery layer.
 *
 * Orchestrates museum search and nearby discovery with provider hierarchy:
 *   1. Geoapify Places API (Primary — fast, reliable, rate-friendly)
 *   2. OpenStreetMap Overpass (Fallback — resilient, bounded timeout)
 *
 * Handles deduplication, caching, and graceful failure propagation.
 */
import { geoapifyMuseumProvider } from '../providers/geoapifyMuseumProvider'
import { overpassMuseumProvider } from '../providers/overpassMuseumProvider'
import type { Museum } from '../utils/normalizeMuseum'
import { roundCoord } from '../utils/simpleCache'

export interface SearchMuseumsResult {
    museums: Museum[]
    total: number
    searchScope: 'location_required' | 'local'
    attribution: string
    provider: 'geoapify' | 'overpass'
}

/**
 * Deduplicate museums across providers based on:
 * 1. OSM ID
 * 2. Provider ID
 * 3. Approximate coordinates (~50m) + normalized name
 */
export function deduplicateMuseums(museums: Museum[]): Museum[] {
    const seen = new Set<string>()
    const deduplicated: Museum[] = []

    for (const m of museums) {
        const normName = (m.name || '').toLowerCase().replace(/[^a-z0-9]/g, '')
        const latKey = m.location?.latitude !== undefined ? roundCoord(m.location.latitude) : ''
        const lngKey = m.location?.longitude !== undefined ? roundCoord(m.location.longitude) : ''
        const geoKey = latKey && lngKey && normName ? `geo:${latKey}:${lngKey}:${normName}` : null

        const keysToCheck: string[] = []
        if (m.osmId) keysToCheck.push(m.osmId)
        if (m.id) keysToCheck.push(m.id)
        if (geoKey) keysToCheck.push(geoKey)

        const isDuplicate = keysToCheck.some(k => seen.has(k))
        if (!isDuplicate) {
            for (const k of keysToCheck) seen.add(k)
            deduplicated.push(m)
        }
    }

    return deduplicated
}

export const museumDiscoveryService = {
    /**
     * Check if a museum is already in memory cache across any provider
     */
    getCachedDetail(id: string): Museum | undefined {
        const geoCached = typeof geoapifyMuseumProvider.getCachedDetail === 'function' ? geoapifyMuseumProvider.getCachedDetail(id) : undefined
        if (geoCached) return geoCached
        return typeof overpassMuseumProvider.getCachedDetail === 'function' ? overpassMuseumProvider.getCachedDetail(id) : undefined
    },

    /**
     * Retrieve full details for a museum by ID.
     * Checks caches, then routes by ID prefix or tries primary with fallback.
     */
    async getMuseumDetails(id: string, skipEnrichment = false): Promise<Museum> {
        // 1. Memory cache check
        const cached = this.getCachedDetail(id)
        if (cached) return cached

        // 2. Route by provider prefix if explicit
        if (id.startsWith('geoapify:')) {
            if (geoapifyMuseumProvider.isConfigured()) {
                try {
                    return await geoapifyMuseumProvider.getDetails(id, skipEnrichment)
                } catch (geoErr) {
                    console.warn(`[MUSE MuseumDiscovery] Geoapify getDetails failed for "${id}":`, (geoErr as Error).message)
                }
            }
        } else if (id.startsWith('osm:')) {
            try {
                return await overpassMuseumProvider.getDetails(id, skipEnrichment)
            } catch (osmErr) {
                console.warn(`[MUSE MuseumDiscovery] Overpass getDetails failed for "${id}":`, (osmErr as Error).message)
            }
        }

        // 3. Fallback attempts
        if (geoapifyMuseumProvider.isConfigured() && !id.startsWith('osm:')) {
            try {
                return await geoapifyMuseumProvider.getDetails(id, skipEnrichment)
            } catch {
                // fall through to Overpass
            }
        }

        return await overpassMuseumProvider.getDetails(id, skipEnrichment)
    },

    /**
     * Search museums nearby given coordinates
     */
    async getNearbyMuseums(lat: number, lng: number, radius = 5000, limit = 12): Promise<{ museums: Museum[]; provider: 'geoapify' | 'overpass'; attribution: string }> {
        // Primary: Geoapify
        if (geoapifyMuseumProvider.isConfigured()) {
            try {
                console.log(`[MUSE MuseumDiscovery] Primary provider: Geoapify nearby (lat=${lat}, lng=${lng}, radius=${radius})`)
                const museums = await geoapifyMuseumProvider.searchNearby(lat, lng, radius, limit)
                return {
                    museums: deduplicateMuseums(museums),
                    provider: 'geoapify',
                    attribution: '© Geoapify | © OpenStreetMap contributors',
                }
            } catch (geoErr) {
                console.warn(`[MUSE MuseumDiscovery] Primary provider (Geoapify) failed: ${(geoErr as Error).message}. Falling back to Overpass.`)
            }
        } else {
            console.log('[MUSE MuseumDiscovery] Geoapify not configured (GEOAPIFY_API_KEY missing). Using Overpass fallback.')
        }

        // Fallback: Overpass
        console.log(`[MUSE MuseumDiscovery] Fallback provider: Overpass nearby (lat=${lat}, lng=${lng}, radius=${radius})`)
        const museums = await overpassMuseumProvider.searchNearby(lat, lng, radius, limit)
        return {
            museums: deduplicateMuseums(museums),
            provider: 'overpass',
            attribution: '© OpenStreetMap contributors',
        }
    },

    /**
     * Search museums matching a text query
     */
    async searchMuseums(query: string, lat?: number, lng?: number, limit = 12): Promise<SearchMuseumsResult> {
        const isBroadQuery = lat === undefined && lng === undefined
        const geoHint = query.replace(/\bmuseums?\b/gi, '').replace(/\bin\b/gi, '').replace(/\bnear\b/gi, '').trim()
        const broadTerms = ['india', 'world', 'global', 'all', 'everywhere', '']

        if (isBroadQuery && broadTerms.includes(geoHint.toLowerCase())) {
            console.warn(`[MUSE MuseumDiscovery] Overbroad query without location anchor: "${query}"`)
            return {
                museums: [],
                total: 0,
                searchScope: 'location_required',
                attribution: '© OpenStreetMap contributors',
                provider: 'geoapify',
            }
        }

        // Primary: Geoapify
        if (geoapifyMuseumProvider.isConfigured()) {
            try {
                console.log(`[MUSE MuseumDiscovery] Primary provider: Geoapify search (q="${query}")`)
                const museums = await geoapifyMuseumProvider.searchText(query, lat, lng, limit)
                const deduped = deduplicateMuseums(museums)
                return {
                    museums: deduped,
                    total: deduped.length,
                    searchScope: deduped.length === 0 && isBroadQuery ? 'location_required' : 'local',
                    attribution: '© Geoapify | © OpenStreetMap contributors',
                    provider: 'geoapify',
                }
            } catch (geoErr) {
                console.warn(`[MUSE MuseumDiscovery] Primary provider (Geoapify) failed: ${(geoErr as Error).message}. Falling back to Overpass.`)
            }
        } else {
            console.log('[MUSE MuseumDiscovery] Geoapify not configured (GEOAPIFY_API_KEY missing). Using Overpass fallback.')
        }

        // Fallback: Overpass
        console.log(`[MUSE MuseumDiscovery] Fallback provider: Overpass search (q="${query}")`)
        const museums = await overpassMuseumProvider.searchText(query, lat, lng, limit)
        const deduped = deduplicateMuseums(museums)
        return {
            museums: deduped,
            total: deduped.length,
            searchScope: deduped.length === 0 && isBroadQuery ? 'location_required' : 'local',
            attribution: '© OpenStreetMap contributors',
            provider: 'overpass',
        }
    },
}
