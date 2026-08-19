import apiClient from './apiClient'
import type { Trip, TripPreferences, Itinerary } from '@/types'

export const tripService = {
    async analyzeTrip(message: string, language: string): Promise<TripPreferences> {
        const res = await apiClient.post('/trips/analyze', { message, language })
        return res.data.preferences as TripPreferences
    },

    async createTrip(preferences: TripPreferences): Promise<Trip> {
        const res = await apiClient.post('/trips', preferences)
        return res.data.trip as Trip
    },

    async generateItinerary(tripId: string, language: string): Promise<Itinerary> {
        const res = await apiClient.post('/trips/itinerary', { tripId, language })
        return res.data.itinerary as Itinerary
    },

    async getTrips(): Promise<Trip[]> {
        const res = await apiClient.get('/trips')
        return res.data.trips as Trip[]
    },

    async getTrip(id: string): Promise<Trip> {
        const res = await apiClient.get(`/trips/${id}`)
        return res.data.trip as Trip
    },
}
