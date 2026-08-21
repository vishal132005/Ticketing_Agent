/**
 * Normalizes OpenStreetMap Overpass API results into the backend Museum type.
 * No fabrication — only maps fields that exist in OSM tags.
 */
import type { Museum } from './normalizeMuseum'

export interface OsmElement {
    type: 'node' | 'way' | 'relation'
    id: number
    lat?: number    // present on nodes
    lon?: number
    center?: { lat: number; lon: number }  // present on ways/relations with out center
    tags: Record<string, string>
}

/** Build a stable, parseable OSM ID string */
export function buildOsmId(element: OsmElement): string {
    return `osm:${element.type}:${element.id}`
}

/** Extract lat/lng from node or way/relation center */
export function extractCoords(el: OsmElement): { lat: number; lng: number } | null {
    if (el.lat !== undefined && el.lon !== undefined) {
        return { lat: el.lat, lng: el.lon }
    }
    if (el.center) {
        return { lat: el.center.lat, lng: el.center.lon }
    }
    return null
}

/** Build a human-readable address from addr:* OSM tags */
function buildAddress(tags: Record<string, string>): string | undefined {
    const parts = [
        tags['addr:housenumber'],
        tags['addr:street'],
        tags['addr:city'] ?? tags['addr:town'] ?? tags['addr:village'],
        tags['addr:postcode'],
        tags['addr:country'],
    ].filter(Boolean)
    return parts.length > 0 ? parts.join(', ') : undefined
}

/** Derive category labels from OSM tourism/amenity tags */
function buildCategories(tags: Record<string, string>): string[] {
    const categories: string[] = []

    const museumType = tags['museum']
    if (museumType) {
        const typeMap: Record<string, string> = {
            history: 'History Museum',
            natural: 'Natural History Museum',
            science: 'Science Museum',
            art: 'Art Museum',
            children: "Children's Museum",
            local: 'Local Museum',
            technology: 'Technology Museum',
            military: 'Military Museum',
            transport: 'Transport Museum',
            living: 'Living History Museum',
        }
        categories.push(typeMap[museumType] ?? 'Museum')
    } else {
        categories.push('Museum')
    }

    if (tags['tourism'] === 'gallery' || tags['amenity'] === 'arts_centre') {
        categories.push('Art Gallery')
    }
    if (tags['historic']) categories.push('Historic Site')

    return [...new Set(categories)].slice(0, 5)
}

/**
 * Derive a Wikimedia Commons image URL if OSM provides a valid wikimedia_commons tag.
 * Returns undefined when no verifiable image source is present — never fabricates.
 */
function buildPhotoUrls(tags: Record<string, string>): string[] {
    const photos: string[] = []

    // OSM tag: wikimedia_commons=File:SomeName.jpg or Category:...
    const wmc = tags['wikimedia_commons']
    if (wmc && wmc.startsWith('File:')) {
        const fileName = encodeURIComponent(wmc.replace('File:', ''))
        // Wikimedia Commons direct file URL (thumb, 800px wide)
        photos.push(`https://commons.wikimedia.org/wiki/Special:FilePath/${fileName}?width=800`)
    }

    // OSM tag: image=https://...  (contributor-provided direct URL)
    const image = tags['image']
    if (image && (image.startsWith('https://') || image.startsWith('http://'))) {
        photos.push(image)
    }

    return photos
}

/**
 * Parse OSM opening_hours string into weekdayText array.
 * Full OSM oh parsing is complex; we expose the raw string as a single entry
 * so the frontend can display it without fabricating structure.
 */
function buildOpeningHours(tags: Record<string, string>) {
    const oh = tags['opening_hours']
    if (!oh) return undefined
    return {
        weekdayText: [oh],
    }
}

/** Haversine distance in metres */
export function haversineMeters(
    lat1: number, lng1: number,
    lat2: number, lng2: number
): number {
    const R = 6371000
    const φ1 = (lat1 * Math.PI) / 180
    const φ2 = (lat2 * Math.PI) / 180
    const Δφ = ((lat2 - lat1) * Math.PI) / 180
    const Δλ = ((lng2 - lng1) * Math.PI) / 180
    const a = Math.sin(Δφ / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

/** Normalize one Overpass element into the backend Museum type */
export function normalizeOsmMuseum(
    el: OsmElement,
    userLat?: number,
    userLng?: number
): Museum | null {
    const coords = extractCoords(el)
    if (!coords) return null  // can't use a museum without coordinates

    const tags = el.tags || {}
    const name = tags['name'] ?? tags['name:en'] ?? tags['int_name']
    if (!name) return null  // unnamed objects are not useful

    const id = buildOsmId(el)
    const distanceMeters = userLat !== undefined && userLng !== undefined
        ? haversineMeters(userLat, userLng, coords.lat, coords.lng)
        : undefined
    const distanceKm = distanceMeters !== undefined
        ? Math.round((distanceMeters / 1000) * 10) / 10
        : undefined

    return {
        id,
        name,
        description: tags['description'] ?? undefined,
        location: {
            latitude: coords.lat,
            longitude: coords.lng,
            address: buildAddress(tags),
            city: tags['addr:city'] ?? tags['addr:town'] ?? undefined,
            country: tags['addr:country'] ?? undefined,
        },
        distanceMeters,
        distanceKm,
        rating: undefined,       // OSM has no rating system
        reviewCount: undefined,
        photos: buildPhotoUrls(tags),
        categories: buildCategories(tags),
        openingHours: buildOpeningHours(tags),
        website: tags['website'] ?? tags['contact:website'] ?? undefined,
        phone: tags['phone'] ?? tags['contact:phone'] ?? undefined,
        source: 'supabase',      // will be upgraded to 'combined' on enrichment merge
        googlePlaceId: undefined,
        osmId: id,
    }
}
