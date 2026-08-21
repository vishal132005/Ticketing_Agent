/**
 * MuseumDataProvider — abstract interface for museum data sources.
 * Controllers depend on this interface, not on any concrete provider.
 * Swap Google Places ↔ Overpass by changing the active export only.
 */
import type { Museum } from '../utils/normalizeMuseum'

export interface MuseumDataProvider {
    /**
     * Find museums near a coordinate pair.
     */
    searchNearby(
        lat: number,
        lng: number,
        radiusMeters: number,
        limit?: number
    ): Promise<Museum[]>

    /**
     * Find museums matching a text query, optionally biased toward a location.
     */
    searchText(
        query: string,
        lat?: number,
        lng?: number,
        limit?: number
    ): Promise<Museum[]>

    /**
     * Retrieve a single museum by its stable provider-specific ID.
     * OSM IDs look like: osm:node:123  osm:way:456  osm:relation:789
     */
    getDetails(id: string, skipEnrichment?: boolean): Promise<Museum>
    
    /**
     * Retrieve a cached museum by ID without doing any network calls.
     */
    getCachedDetail?(id: string): Museum | undefined
}

export type { Museum }
