import axios from 'axios'
import { env } from '../config/env'

const BASE_URL = 'https://routes.googleapis.com/directions/v2:computeRoutes'

export type TravelMode = 'DRIVE' | 'WALK' | 'BICYCLE' | 'TRANSIT'

export interface RouteRequest {
    originLat: number
    originLng: number
    destinationLat: number
    destinationLng: number
    travelMode?: TravelMode
    waypoints?: Array<{ lat: number; lng: number }>
}

export interface RouteResult {
    distanceMeters: number
    durationSeconds: number
    durationText: string
    distanceText: string
    polyline?: string
}

export async function calculateRoute(req: RouteRequest): Promise<RouteResult | null> {
    const body: Record<string, unknown> = {
        origin: {
            location: { latLng: { latitude: req.originLat, longitude: req.originLng } },
        },
        destination: {
            location: { latLng: { latitude: req.destinationLat, longitude: req.destinationLng } },
        },
        travelMode: req.travelMode ?? 'DRIVE',
        computeAlternativeRoutes: false,
        routeModifiers: { avoidTolls: false },
        languageCode: 'en-US',
        units: 'METRIC',
    }

    if (req.waypoints && req.waypoints.length > 0) {
        body.intermediates = req.waypoints.map(wp => ({
            location: { latLng: { latitude: wp.lat, longitude: wp.lng } },
        }))
    }

    const res = await axios.post(BASE_URL, body, {
        headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': env.googleMapsApiKey,
            'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline',
        },
        timeout: 8000,
    })

    const route = res.data.routes?.[0]
    if (!route) return null

    const distanceMeters = route.distanceMeters ?? 0
    const durationSeconds = parseInt(route.duration ?? '0')

    return {
        distanceMeters,
        durationSeconds,
        durationText: formatDuration(durationSeconds),
        distanceText: formatDistance(distanceMeters),
        polyline: route.polyline?.encodedPolyline,
    }
}

function formatDuration(seconds: number): string {
    const hours = Math.floor(seconds / 3600)
    const minutes = Math.floor((seconds % 3600) / 60)
    if (hours > 0) return `${hours} hr ${minutes} min`
    return `${minutes} min`
}

function formatDistance(meters: number): string {
    if (meters >= 1000) return `${(meters / 1000).toFixed(1)} km`
    return `${meters} m`
}
