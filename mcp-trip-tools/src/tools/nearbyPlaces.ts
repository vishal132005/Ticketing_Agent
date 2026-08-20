import { z } from 'zod'
import { fetchNearbyPlaces } from '../providers/overpass.js'

export const getNearbyPlacesSchema = {
  latitude: z.number().describe('Latitude of the reference point (e.g. museum)'),
  longitude: z.number().describe('Longitude of the reference point (e.g. museum)'),
  radius_meters: z.number().optional().default(800).describe('Search radius in meters (default 800)'),
  category: z.enum(['restaurant', 'cafe', 'parking', 'attraction']).optional().describe('Filter by category'),
}

export async function handleGetNearbyPlaces(args: {
  latitude: number
  longitude: number
  radius_meters?: number
  category?: 'restaurant' | 'cafe' | 'parking' | 'attraction'
}) {
  const places = await fetchNearbyPlaces(
    args.latitude,
    args.longitude,
    args.radius_meters ?? 800,
    args.category
  )

  return {
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify(places, null, 2),
      },
    ],
  }
}
