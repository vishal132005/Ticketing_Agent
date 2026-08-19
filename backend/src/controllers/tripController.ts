import { Request, Response, NextFunction } from 'express'
import { z } from 'zod'
import supabase from '../config/supabase'
import { generateItinerary } from '../services/itineraryService'
import { geocodeAddress } from '../providers/nominatimGeocodingProvider'
import { ApiError } from '../middleware/errorHandler'
import { v4 as uuidv4 } from 'uuid'

const analyzeTripSchema = z.object({
    message: z.string().min(1).max(2000),
    language: z.enum(['en', 'hi', 'mr', 'fr']).default('en'),
})

const createTripSchema = z.object({
    destination: z.string().min(1),
    destinationLocation: z.object({
        type: z.string(),
        latitude: z.number(),
        longitude: z.number(),
        city: z.string().optional(),
        country: z.string().optional(),
        address: z.string().optional(),
    }).optional(),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
    durationDays: z.number().min(1).max(30).optional(),
    interests: z.array(z.string()).default([]),
    travelGroup: z.enum(['solo', 'couple', 'family', 'friends', 'group']).default('solo'),
    budgetLevel: z.enum(['budget', 'moderate', 'luxury']).optional(),
    language: z.enum(['en', 'hi', 'mr', 'fr']).default('en'),
})

const generateItinerarySchema = z.object({
    tripId: z.string().uuid(),
    language: z.enum(['en', 'hi', 'mr', 'fr']).default('en'),
})

export { analyzeTripSchema, createTripSchema, generateItinerarySchema }

function extractUserId(req: Request): string | undefined {
    const auth = req.headers.authorization
    if (!auth?.startsWith('Bearer ')) return undefined
    try {
        const payload = JSON.parse(Buffer.from(auth.split('.')[1], 'base64').toString())
        return payload.sub as string | undefined
    } catch { return undefined }
}

export async function analyzeTrip(req: Request, res: Response, next: NextFunction) {
    try {
        const { message } = analyzeTripSchema.parse(req.body)

        // Simple extraction — the real analysis happens via AI in the chat
        // This endpoint helps the TripPlannerPage pre-fill form fields
        const destination = extractDestination(message)
        const dates = extractDates(message)

        res.json({
            preferences: {
                destination: destination ?? '',
                interests: extractInterests(message),
                travelGroup: 'solo',
                startDate: dates.start,
                endDate: dates.end,
            },
        })
    } catch (err) {
        next(err)
    }
}

export async function createTrip(req: Request, res: Response, next: NextFunction) {
    try {
        const data = createTripSchema.parse(req.body)
        const userId = extractUserId(req)
        const tripId = uuidv4()

        // Geocode destination if coordinates not provided
        let lat = data.destinationLocation?.latitude
        let lng = data.destinationLocation?.longitude

        if (!lat || !lng) {
            const geocodeResults = await geocodeAddress(data.destination)
            if (geocodeResults.length > 0) {
                lat = geocodeResults[0].latitude
                lng = geocodeResults[0].longitude
            }
        }

        const { error } = await supabase.from('trips').insert({
            id: tripId,
            user_id: userId,
            destination: data.destination,
            destination_lat: lat,
            destination_lng: lng,
            start_date: data.startDate,
            end_date: data.endDate,
            duration_days: data.durationDays ?? 2,
            travel_group: data.travelGroup,
            interests: data.interests,
            budget_level: data.budgetLevel,
            status: 'planning',
        })

        if (error) throw new ApiError('TRIP_CREATE_FAILED', `Failed to create trip: ${error.message}`, 500)

        res.status(201).json({
            trip: {
                id: tripId,
                destination: data.destination,
                destinationLocation: data.destinationLocation ?? { latitude: lat, longitude: lng, type: 'destination' },
                startDate: data.startDate,
                endDate: data.endDate,
                durationDays: data.durationDays ?? 2,
                travelGroup: data.travelGroup,
                interests: data.interests,
            },
        })
    } catch (err) {
        next(err)
    }
}

export async function generateTripItinerary(req: Request, res: Response, next: NextFunction) {
    try {
        const { tripId, language } = generateItinerarySchema.parse(req.body)

        // Load trip from DB
        const { data: trip, error } = await supabase
            .from('trips')
            .select('*')
            .eq('id', tripId)
            .single()

        if (error || !trip) throw new ApiError('TRIP_NOT_FOUND', 'Trip not found', 404)

        const itinerary = await generateItinerary({
            destination: trip.destination,
            destinationLat: trip.destination_lat,
            destinationLng: trip.destination_lng,
            startDate: trip.start_date,
            endDate: trip.end_date,
            interests: trip.interests ?? [],
            travelGroup: trip.travel_group ?? 'solo',
            userId: trip.user_id,
            tripId,
        })

        // Update itinerary language
        itinerary.language = language

        res.json({ itinerary })
    } catch (err) {
        next(err)
    }
}

export async function getTrips(req: Request, res: Response, next: NextFunction) {
    try {
        const userId = extractUserId(req)
        let query = supabase.from('trips').select('*').order('created_at', { ascending: false }).limit(20)
        if (userId) query = query.eq('user_id', userId)

        const { data } = await query
        res.json({ trips: data ?? [] })
    } catch (err) {
        next(err)
    }
}

export async function getTrip(req: Request, res: Response, next: NextFunction) {
    try {
        const id = req.params['id'] as string
        const { data, error } = await supabase
            .from('trips')
            .select('*, itineraries(*)')
            .eq('id', id)
            .single()

        if (error || !data) throw new ApiError('TRIP_NOT_FOUND', 'Trip not found', 404)
        res.json({ trip: data })
    } catch (err) {
        next(err)
    }
}

// Simple text extraction helpers for analyzeTrip
function extractDestination(text: string): string | null {
    const patterns = [
        /(?:in|to|visit|around|near|at)\s+([A-Z][a-zA-Z\s]+?)(?:\s+museum|\s+for|\s+trip|$)/i,
        /([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)\s+(?:museums?|galleries)/i,
    ]
    for (const p of patterns) {
        const m = text.match(p)
        if (m) return m[1].trim()
    }
    return null
}

function extractDates(text: string): { start?: string; end?: string } {
    // Basic date extraction — full NLP handled by AI in chat
    return {}
}

function extractInterests(text: string): string[] {
    const keywords = ['history', 'art', 'science', 'nature', 'culture', 'technology', 'children', 'military']
    return keywords.filter(k => text.toLowerCase().includes(k))
}
