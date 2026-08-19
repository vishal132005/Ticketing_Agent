import apiClient from './apiClient'
import type { LocationContext } from '@/types'

export interface LocationSearchResult {
    placeId: string
    name: string
    address: string
    latitude: number
    longitude: number
    city?: string
    country?: string
}

export const locationService = {
    async searchLocation(query: string): Promise<LocationSearchResult[]> {
        const res = await apiClient.get('/location/search', { params: { q: query } })
        return res.data.results as LocationSearchResult[]
    },

    async reverseGeocode(lat: number, lng: number): Promise<LocationContext> {
        const res = await apiClient.get('/location/reverse', { params: { lat, lng } })
        return res.data.location as LocationContext
    },

    getCurrentPosition(): Promise<GeolocationPosition> {
        return new Promise((resolve, reject) => {
            if (!navigator.geolocation) {
                reject(new Error('Geolocation is not supported by this browser.'))
                return
            }
            navigator.geolocation.getCurrentPosition(resolve, reject, {
                enableHighAccuracy: true,
                timeout: 10000,
                maximumAge: 60000,
            })
        })
    },
}
