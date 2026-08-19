import axios from 'axios'
import { env } from '../config/env'

const BASE_URL = 'https://maps.googleapis.com/maps/api/geocode/json'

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

function extractComponent(components: Array<{ long_name: string; short_name: string; types: string[] }>, type: string): string | undefined {
    return components.find(c => c.types.includes(type))?.long_name
}

/**
 * Forward geocoding — address/place name → coordinates
 */
export async function geocodeAddress(address: string): Promise<GeocodeResult[]> {
    const res = await axios.get(BASE_URL, {
        params: {
            address,
            key: env.googleMapsApiKey,
        },
    })

    if (res.data.status === 'ZERO_RESULTS') return []

    return (res.data.results ?? []).slice(0, 5).map((r: {
        place_id: string;
        formatted_address: string;
        geometry: { location: { lat: number; lng: number } };
        address_components: Array<{ long_name: string; short_name: string; types: string[] }>;
    }) => ({
        placeId: r.place_id,
        name: r.formatted_address.split(',')[0],
        address: r.formatted_address,
        latitude: r.geometry.location.lat,
        longitude: r.geometry.location.lng,
        city: extractComponent(r.address_components, 'locality') ||
              extractComponent(r.address_components, 'administrative_area_level_2'),
        country: extractComponent(r.address_components, 'country'),
        countryCode: r.address_components.find((c: { types: string[] }) => c.types.includes('country'))?.short_name,
    }))
}

/**
 * Reverse geocoding — coordinates → address/location info
 */
export async function reverseGeocode(lat: number, lng: number): Promise<GeocodeResult | null> {
    const res = await axios.get(BASE_URL, {
        params: {
            latlng: `${lat},${lng}`,
            key: env.googleMapsApiKey,
        },
    })

    if (res.data.status === 'ZERO_RESULTS' || !res.data.results?.length) return null

    const r = res.data.results[0]
    const components = r.address_components ?? []

    return {
        placeId: r.place_id,
        name: extractComponent(components, 'locality') ||
              extractComponent(components, 'administrative_area_level_2') ||
              r.formatted_address.split(',')[0],
        address: r.formatted_address,
        latitude: lat,
        longitude: lng,
        city: extractComponent(components, 'locality') ||
              extractComponent(components, 'administrative_area_level_2'),
        country: extractComponent(components, 'country'),
        countryCode: components.find((c: { types: string[] }) => c.types.includes('country'))?.short_name,
    }
}
