import axios from 'axios'

export interface PlaceResult {
  name: string
  category: 'restaurant' | 'cafe' | 'parking' | 'attraction'
  distance: number // in meters
  latitude: number
  longitude: number
  address?: string
  opening_hours?: string
  rating?: number
}

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
]

/**
 * Calculate Haversine distance in meters between two lat/lng pairs
 */
function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000 // Earth radius in meters
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLon = ((lon2 - lon1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return Math.round(R * c)
}

/**
 * Fetch nearby places using OpenStreetMap Overpass with optional Google Places fallback/upgrade
 */
export async function fetchNearbyPlaces(
  lat: number,
  lng: number,
  radiusMeters: number = 800,
  category?: 'restaurant' | 'cafe' | 'parking' | 'attraction'
): Promise<PlaceResult[]> {
  const googleApiKey = process.env['GOOGLE_PLACES_API_KEY']
  if (googleApiKey) {
    try {
      const googleResults = await fetchFromGooglePlaces(lat, lng, radiusMeters, category, googleApiKey)
      if (googleResults.length > 0) {
        return googleResults
      }
    } catch (err) {
      console.warn('[MCP Overpass] Google Places query failed, falling back to Overpass:', err instanceof Error ? err.message : err)
    }
  }

  return fetchFromOverpass(lat, lng, radiusMeters, category)
}

async function fetchFromOverpass(
  lat: number,
  lng: number,
  radiusMeters: number,
  category?: 'restaurant' | 'cafe' | 'parking' | 'attraction'
): Promise<PlaceResult[]> {
  let categoryFilter = ''
  if (category === 'restaurant') {
    categoryFilter = 'node["amenity"="restaurant"]'
  } else if (category === 'cafe') {
    categoryFilter = 'node["amenity"="cafe"]'
  } else if (category === 'parking') {
    categoryFilter = 'node["amenity"="parking"]'
  } else if (category === 'attraction') {
    categoryFilter = 'node["tourism"~"attraction|museum|artwork|viewpoint"]'
  } else {
    categoryFilter = `
      node["amenity"="restaurant"](around:${radiusMeters},${lat},${lng});
      node["amenity"="cafe"](around:${radiusMeters},${lat},${lng});
      node["amenity"="parking"](around:${radiusMeters},${lat},${lng});
      node["tourism"~"attraction|museum|artwork|viewpoint"](around:${radiusMeters},${lat},${lng});
    `
  }

  const query = `
    [out:json][timeout:10];
    (
      ${category ? `${categoryFilter}(around:${radiusMeters},${lat},${lng});` : categoryFilter}
    );
    out body 25;
  `

  let lastError: Error | null = null
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const response = await axios.post(endpoint, `data=${encodeURIComponent(query)}`, {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        timeout: 8000,
      })

      const elements = response.data?.elements ?? []
      const results: PlaceResult[] = []

      for (const el of elements) {
        if (!el.tags || !el.tags.name) continue

        let placeCat: 'restaurant' | 'cafe' | 'parking' | 'attraction' = 'attraction'
        if (el.tags.amenity === 'restaurant') placeCat = 'restaurant'
        else if (el.tags.amenity === 'cafe') placeCat = 'cafe'
        else if (el.tags.amenity === 'parking') placeCat = 'parking'

        const dist = haversineDistance(lat, lng, el.lat, el.lon)

        results.push({
          name: el.tags.name,
          category: placeCat,
          distance: dist,
          latitude: el.lat,
          longitude: el.lon,
          address: el.tags['addr:street'] ? `${el.tags['addr:street']} ${el.tags['addr:housenumber'] ?? ''}`.trim() : undefined,
          opening_hours: el.tags.opening_hours ?? undefined,
        })
      }

      // Sort by distance
      results.sort((a, b) => a.distance - b.distance)
      return results.slice(0, 15)
    } catch (err) {
      lastError = err instanceof Error ? err : new Error('Overpass request failed')
    }
  }

  console.error('[MCP Overpass] All Overpass endpoints failed:', lastError?.message)
  return []
}

async function fetchFromGooglePlaces(
  lat: number,
  lng: number,
  radiusMeters: number,
  category: string | undefined,
  apiKey: string
): Promise<PlaceResult[]> {
  const typeMap: Record<string, string> = {
    restaurant: 'restaurant',
    cafe: 'cafe',
    parking: 'parking',
    attraction: 'tourist_attraction',
  }
  const placeType = category ? typeMap[category] : 'restaurant'

  const url = `https://maps.googleapis.com/maps/api/place/nearbysearch/json?location=${lat},${lng}&radius=${radiusMeters}&type=${placeType}&key=${apiKey}`
  const res = await axios.get(url, { timeout: 5000 })
  const results = res.data?.results ?? []

  return results.slice(0, 10).map((p: any) => {
    const pLat = p.geometry?.location?.lat ?? lat
    const pLng = p.geometry?.location?.lng ?? lng
    const dist = haversineDistance(lat, lng, pLat, pLng)
    let cat: 'restaurant' | 'cafe' | 'parking' | 'attraction' = 'restaurant'
    if (p.types?.includes('cafe')) cat = 'cafe'
    else if (p.types?.includes('parking')) cat = 'parking'
    else if (p.types?.includes('tourist_attraction') || p.types?.includes('museum')) cat = 'attraction'

    return {
      name: p.name,
      category: cat,
      distance: dist,
      latitude: pLat,
      longitude: pLng,
      rating: p.rating,
      address: p.vicinity,
      opening_hours: p.opening_hours?.open_now !== undefined ? (p.opening_hours.open_now ? 'Open now' : 'Closed') : undefined,
    }
  })
}
