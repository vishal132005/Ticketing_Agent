/**
 * Google Places API v1 provider
 * Uses the new Places API (places.googleapis.com/v1)
 * NOT the legacy maps.googleapis.com/maps/api/place endpoint
 */
import axios from 'axios'
import { env } from '../config/env'

const BASE_URL = 'https://places.googleapis.com/v1'

// Fields to request for nearby/search results
const BASIC_FIELDS = [
    'places.id',
    'places.displayName',
    'places.formattedAddress',
    'places.location',
    'places.rating',
    'places.userRatingCount',
    'places.priceLevel',
    'places.photos',
    'places.regularOpeningHours',
    'places.currentOpeningHours',
    'places.nationalPhoneNumber',
    'places.websiteUri',
    'places.types',
    'places.editorialSummary',
    'places.accessibilityOptions',
    'places.primaryType',
].join(',')

// Full fields for detail page
const DETAIL_FIELDS = [
    'id',
    'displayName',
    'formattedAddress',
    'location',
    'rating',
    'userRatingCount',
    'priceLevel',
    'photos',
    'regularOpeningHours',
    'currentOpeningHours',
    'nationalPhoneNumber',
    'websiteUri',
    'types',
    'editorialSummary',
    'accessibilityOptions',
    'primaryType',
    'shortFormattedAddress',
    'addressComponents',
].join(',')

export interface GooglePlace {
    id: string
    displayName?: { text: string; languageCode?: string }
    formattedAddress?: string
    location?: { latitude: number; longitude: number }
    rating?: number
    userRatingCount?: number
    priceLevel?: string
    photos?: Array<{ name: string; widthPx: number; heightPx: number }>
    regularOpeningHours?: {
        openNow?: boolean
        periods?: Array<{
            open: { day: number; hour: number; minute: number }
            close?: { day: number; hour: number; minute: number }
        }>
        weekdayDescriptions?: string[]
    }
    currentOpeningHours?: { openNow?: boolean }
    nationalPhoneNumber?: string
    websiteUri?: string
    types?: string[]
    primaryType?: string
    editorialSummary?: { text: string; languageCode?: string }
    accessibilityOptions?: { wheelchairAccessibleEntrance?: boolean }
    shortFormattedAddress?: string
}

/**
 * Build a public photo URL from a Places photo name
 * Format: places/{placeId}/photos/{photoRef}
 */
export function buildPhotoUrl(photoName: string, maxWidth = 800): string {
    return `${BASE_URL}/${photoName}/media?maxWidthPx=${maxWidth}&key=${env.googleMapsApiKey}`
}

/**
 * Nearby Search — returns museums near lat/lng
 */
export async function searchNearbyMuseums(
    lat: number,
    lng: number,
    radiusMeters = 5000,
    maxResults = 20
): Promise<GooglePlace[]> {
    const body = {
        includedTypes: ['museum', 'art_gallery', 'tourist_attraction'],
        maxResultCount: Math.min(maxResults, 20),
        locationRestriction: {
            circle: {
                center: { latitude: lat, longitude: lng },
                radius: radiusMeters,
            },
        },
        rankPreference: 'DISTANCE',
    }

    const res = await axios.post(`${BASE_URL}/places:searchNearby`, body, {
        headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': env.googleMapsApiKey,
            'X-Goog-FieldMask': BASIC_FIELDS,
        },
    })

    return res.data.places ?? []
}

/**
 * Text Search — search museums by query string
 */
export async function searchMuseumsByText(
    query: string,
    lat?: number,
    lng?: number,
    maxResults = 20
): Promise<GooglePlace[]> {
    const body: Record<string, unknown> = {
        textQuery: `${query} museum`,
        maxResultCount: Math.min(maxResults, 20),
        includedType: 'museum',
    }

    // Bias toward a location if provided (does NOT restrict to it)
    if (lat !== undefined && lng !== undefined) {
        body.locationBias = {
            circle: {
                center: { latitude: lat, longitude: lng },
                radius: 50000, // 50km bias
            },
        }
    }

    const res = await axios.post(`${BASE_URL}/places:searchText`, body, {
        headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': env.googleMapsApiKey,
            'X-Goog-FieldMask': BASIC_FIELDS,
        },
    })

    return res.data.places ?? []
}

/**
 * Place Details — full details for a specific place
 */
export async function getPlaceDetails(placeId: string): Promise<GooglePlace> {
    // placeId may come as "places/ChIJ..." or just "ChIJ..."
    const resourceName = placeId.startsWith('places/') ? placeId : `places/${placeId}`

    const res = await axios.get(`${BASE_URL}/${resourceName}`, {
        headers: {
            'X-Goog-Api-Key': env.googleMapsApiKey,
            'X-Goog-FieldMask': DETAIL_FIELDS,
        },
    })

    return res.data as GooglePlace
}
