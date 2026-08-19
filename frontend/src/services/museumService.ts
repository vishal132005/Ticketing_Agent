import apiClient from './apiClient'
import type { Museum, NearbyMuseumsParams, SearchMuseumsParams } from '@/types'

export const museumService = {
    async getNearby(params: NearbyMuseumsParams): Promise<Museum[]> {
        const res = await apiClient.get('/museums/nearby', {
            params: { lat: params.lat, lng: params.lng, radius: params.radius, limit: params.limit },
        })
        return res.data.museums as Museum[]
    },

    async search(params: SearchMuseumsParams): Promise<Museum[]> {
        const res = await apiClient.get('/museums/search', {
            params: {
                q: params.query,
                lat: params.location?.latitude,
                lng: params.location?.longitude,
                limit: params.limit,
            },
        })
        return res.data.museums as Museum[]
    },

    async getById(id: string): Promise<Museum> {
        const res = await apiClient.get(`/museums/${encodeURIComponent(id)}`)
        return res.data.museum as Museum
    },
}
