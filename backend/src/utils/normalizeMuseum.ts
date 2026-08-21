/**
 * Normalizes API results into the backend Museum type.
 * Supports both Google Places (legacy) and OSM providers.
 * All field mappings are explicit — we never fabricate data.
 */
import type { GooglePlace } from '../providers/googlePlacesProvider'
import { buildPhotoUrl } from '../providers/googlePlacesProvider'

// These match src/types/index.ts in the frontend exactly
export interface Museum {
    id: string
    name: string
    description?: string
    location: {
        latitude: number
        longitude: number
        address?: string
        city?: string
        country?: string
    }
    distanceMeters?: number
    distanceKm?: number
    rating?: number
    reviewCount?: number
    photos: string[]
    categories: string[]
    openingHours?: {
        isOpen?: boolean
        periods?: Array<{
            open: { day: number; time: string }
            close?: { day: number; time: string }
        }>
        weekdayText?: string[]
    }
    website?: string
    phone?: string
    source: 'google_places' | 'osm' | 'supabase' | 'combined'
    googlePlaceId?: string
    osmId?: string
    shortDescription?: string
    heroImage?: string
    images?: Array<{
        url: string
        thumbnailUrl: string
        title: string
        sourceUrl: string
        width?: number
        height?: number
    }>
    wikipedia?: {
        title: string
        url: string
        extract: string
        thumbnailUrl?: string
        wikidataId?: string
    }
    ticketInfo?: {
        adult?: number
        child?: number
        senior?: number
        currency?: string
        freeEntry?: boolean
        bookingUrl?: string
        partner?: boolean
        ticketTypes?: Array<{ name: string; price: number }>
    }
    highlights?: string[]
    galleries?: string[]
    events?: Array<{ title: string; dateRange: string; description: string; sourceUrl?: string }>
    officialSource?: {
        website?: string
        bookingUrl?: string
        eventsUrl?: string
        lastVerifiedAt?: string
    }
    visitorInfo?: {
        openingHours?: string[]
        accessibility?: string[]
        photographyRules?: string
    }
}

const MUSEUM_TYPE_LABELS: Record<string, string> = {
    museum: 'Museum',
    art_gallery: 'Art Gallery',
    tourist_attraction: 'Tourist Attraction',
    cultural_landmark: 'Cultural Landmark',
    historical_landmark: 'Historical Landmark',
    monument: 'Monument',
    science_museum: 'Science Museum',
    natural_history_museum: 'Natural History Museum',
    history_museum: 'History Museum',
    children_museum: "Children's Museum",
}

function formatTime(hour: number, minute: number): string {
    return `${String(hour).padStart(2, '0')}${String(minute).padStart(2, '0')}`
}

export function normalizeMuseum(place: GooglePlace, distanceMeters?: number): Museum {
    const placeId = place.id ?? ''
    const name = place.displayName?.text ?? 'Unknown Museum'
    const lat = place.location?.latitude ?? 0
    const lng = place.location?.longitude ?? 0

    // Photos — build accessible URLs (max 5 photos for performance)
    const photos = (place.photos ?? [])
        .slice(0, 5)
        .map(p => buildPhotoUrl(p.name, 800))

    // Categories — normalize type strings to human labels
    const categories = (place.types ?? [])
        .filter(t => MUSEUM_TYPE_LABELS[t] || t.includes('museum') || t.includes('gallery'))
        .map(t => MUSEUM_TYPE_LABELS[t] ?? t.replace(/_/g, ' '))
        .slice(0, 5)

    if (categories.length === 0) categories.push('Museum')

    // Opening hours
    const hours = place.regularOpeningHours
    const openingHours = hours
        ? {
              isOpen: place.currentOpeningHours?.openNow ?? hours.openNow,
              periods: (hours.periods ?? []).map(p => ({
                  open: { day: p.open.day, time: formatTime(p.open.hour, p.open.minute) },
                  close: p.close
                      ? { day: p.close.day, time: formatTime(p.close.hour, p.close.minute) }
                      : undefined,
              })),
              weekdayText: hours.weekdayDescriptions,
          }
        : undefined

    // Distance
    const distKm = distanceMeters ? Math.round((distanceMeters / 1000) * 10) / 10 : undefined

    // Extract city/country from address components (best effort)
    const addressParts = (place.formattedAddress ?? '').split(',')
    const city = addressParts.length >= 2 ? addressParts[addressParts.length - 2]?.trim() : undefined
    const country = addressParts.length >= 1 ? addressParts[addressParts.length - 1]?.trim() : undefined

    return {
        id: placeId,
        name,
        description: place.editorialSummary?.text,
        location: {
            latitude: lat,
            longitude: lng,
            address: place.formattedAddress,
            city,
            country,
        },
        distanceMeters,
        distanceKm: distKm,
        rating: place.rating,
        reviewCount: place.userRatingCount,
        photos,
        categories,
        openingHours,
        website: place.websiteUri,
        phone: place.nationalPhoneNumber,
        source: 'google_places',
        googlePlaceId: placeId,
    }
}

/**
 * Merge Google data with enrichment from Supabase (ticket prices, curated description)
 */
export function mergeWithEnrichment(
    museum: Museum,
    enrichment: {
        description?: string
        ticketPriceAdult?: number
        ticketPriceChild?: number
        ticketPriceSenior?: number
        currency?: string
        freeEntry?: boolean
        bookingUrl?: string
    } | null
): Museum {
    if (!enrichment) return museum

    return {
        ...museum,
        source: 'combined',
        description: enrichment.description ?? museum.description,
        ticketInfo: {
            adult: enrichment.ticketPriceAdult,
            child: enrichment.ticketPriceChild,
            senior: enrichment.ticketPriceSenior,
            currency: enrichment.currency ?? 'INR',
            freeEntry: enrichment.freeEntry,
            bookingUrl: enrichment.bookingUrl,
        },
    }
}
