/**
 * Itinerary generation service
 * Uses real museum data from OpenStreetMap/Overpass to build day-by-day itineraries
 */
import { v4 as uuidv4 } from 'uuid'
import { museumDiscoveryService } from './museumDiscoveryService'
import { mergeWithEnrichment } from '../utils/normalizeMuseum'
import { getMuseumEnrichment } from './museumEnrichmentService'
import { calculateRoute } from '../providers/googleRoutesProvider'
import supabase from '../config/supabase'

export interface ItineraryInput {
    destination: string
    destinationLat: number
    destinationLng: number
    startDate?: string
    endDate?: string
    interests: string[]
    travelGroup: string
    userId?: string
    tripId?: string
}

export interface ItineraryItem {
    id: string
    museumId?: string
    museum?: unknown
    dayNumber: number
    startTime: string
    endTime?: string
    visitDurationMinutes?: number
    travelTimeMinutes?: number
    travelDistanceMeters?: number
    notes?: string
    type: 'museum' | 'transit' | 'meal' | 'rest'
    sortOrder: number
}

export interface ItineraryDay {
    dayNumber: number
    date?: string
    items: ItineraryItem[]
}

export interface GeneratedItinerary {
    id: string
    tripId?: string
    title: string
    summary?: string
    language: string
    days: ItineraryDay[]
    createdAt: string
}

const START_HOUR = 9   // 9 AM default start
const VISIT_DURATION = 90 // minutes per museum
const TRAVEL_BUFFER = 30  // minutes travel buffer between museums

export async function generateItinerary(input: ItineraryInput): Promise<GeneratedItinerary> {
    const { destination, destinationLat, destinationLng, startDate, endDate, interests, travelGroup } = input

    // Calculate number of days
    let durationDays = 2 // default
    if (startDate && endDate) {
        const start = new Date(startDate)
        const end = new Date(endDate)
        durationDays = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1)
    }

    // Fetch real museums via primary Geoapify with Overpass fallback
    const museumsPerDay = 2
    const totalNeeded = Math.min(durationDays * museumsPerDay + 5, 20)
    const discoveryResult = await museumDiscoveryService.getNearbyMuseums(
        destinationLat, destinationLng, 15000, totalNeeded
    )
    const museums = discoveryResult.museums

    if (museums.length === 0) {
        throw new Error(`No museums found near ${destination}`)
    }

    // Score museums by interest alignment
    const scoredMuseums = museums.map(m => ({
        museum: m,
        score: scoreMuseum(m, interests),
    })).sort((a, b) => b.score - a.score)

    // Build days
    const days: ItineraryDay[] = []
    let museumIndex = 0

    for (let day = 1; day <= durationDays; day++) {
        const dayDate = startDate
            ? new Date(new Date(startDate).getTime() + (day - 1) * 86400000).toISOString().split('T')[0]
            : undefined

        const items: ItineraryItem[] = []
        let currentHour = START_HOUR
        let currentMin = 0
        let prevMuseum = scoredMuseums[museumIndex]?.museum ?? null
        let sortOrder = 0

        for (let slot = 0; slot < museumsPerDay; slot++) {
            if (museumIndex >= scoredMuseums.length) break

            const { museum } = scoredMuseums[museumIndex]
            museumIndex++

            // Calculate travel from previous museum
            let travelTimeMin = 0
            let travelDistM = 0
            if (prevMuseum && slot > 0) {
                try {
                    const route = await calculateRoute({
                        originLat: (prevMuseum as { location: { latitude: number } }).location.latitude,
                        originLng: (prevMuseum as { location: { longitude: number } }).location.longitude,
                        destinationLat: museum.location.latitude,
                        destinationLng: museum.location.longitude,
                        travelMode: 'DRIVE',
                    })
                    if (route) {
                        travelTimeMin = Math.ceil(route.durationSeconds / 60)
                        travelDistM = route.distanceMeters
                    }
                } catch {
                    travelTimeMin = TRAVEL_BUFFER
                }

                // Add transit item
                items.push({
                    id: uuidv4(),
                    dayNumber: day,
                    startTime: formatTime(currentHour, currentMin),
                    endTime: formatTime(currentHour, currentMin + travelTimeMin),
                    travelTimeMinutes: travelTimeMin,
                    travelDistanceMeters: travelDistM,
                    type: 'transit',
                    sortOrder: sortOrder++,
                })

                currentMin += travelTimeMin
                normalizeTime(currentHour, currentMin, h => currentHour = h, m => currentMin = m)
            }

            const startTime = formatTime(currentHour, currentMin)
            currentMin += VISIT_DURATION
            normalizeTime(currentHour, currentMin, h => currentHour = h, m => currentMin = m)

            items.push({
                id: uuidv4(),
                museumId: museum.id,
                museum,
                dayNumber: day,
                startTime,
                endTime: formatTime(currentHour, currentMin),
                visitDurationMinutes: VISIT_DURATION,
                travelTimeMinutes: travelTimeMin,
                travelDistanceMeters: travelDistM,
                notes: getVisitNote(museum, travelGroup),
                type: 'museum',
                sortOrder: sortOrder++,
            })

            prevMuseum = museum

            // Lunch break after first museum
            if (slot === 0) {
                const mealStart = formatTime(currentHour, currentMin)
                currentMin += 60
                normalizeTime(currentHour, currentMin, h => currentHour = h, m => currentMin = m)
                items.push({
                    id: uuidv4(),
                    dayNumber: day,
                    startTime: mealStart,
                    endTime: formatTime(currentHour, currentMin),
                    type: 'meal',
                    notes: 'Lunch break',
                    sortOrder: sortOrder++,
                })
            }
        }

        days.push({ dayNumber: day, date: dayDate, items })
    }

    const itinerary: GeneratedItinerary = {
        id: uuidv4(),
        tripId: input.tripId,
        title: `${durationDays}-Day Museum Tour of ${destination}`,
        summary: `A curated ${durationDays}-day itinerary covering ${durationDays * museumsPerDay} museums in ${destination}.`,
        language: 'en',
        days,
        createdAt: new Date().toISOString(),
    }

    // Persist to Supabase if we have a tripId
    if (input.tripId) {
        await saveItineraryToDb(itinerary, input.tripId)
    }

    return itinerary
}

function scoreMuseum(museum: { categories: string[]; rating?: number }, interests: string[]): number {
    let score = museum.rating ?? 3
    const cats = museum.categories.map(c => c.toLowerCase())
    for (const interest of interests) {
        if (cats.some(c => c.includes(interest.toLowerCase()))) score += 2
    }
    return score
}

function formatTime(hour: number, minute: number): string {
    const h = Math.floor(hour + Math.floor(minute / 60))
    const m = minute % 60
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

function normalizeTime(hour: number, minute: number, setHour: (h: number) => void, setMin: (m: number) => void) {
    setHour(hour + Math.floor(minute / 60))
    setMin(minute % 60)
}

function getVisitNote(museum: { categories: string[] }, travelGroup: string): string {
    const cats = museum.categories.join(', ')
    const groupNotes: Record<string, string> = {
        family: 'Great for families with children',
        solo: 'Perfect for self-guided exploration',
        couple: 'Romantic cultural experience',
        friends: 'Fun group visit',
        group: 'Ideal for group tours',
    }
    return `${cats}${groupNotes[travelGroup] ? ` — ${groupNotes[travelGroup]}` : ''}`
}

async function saveItineraryToDb(itinerary: GeneratedItinerary, tripId: string) {
    try {
        await supabase.from('itineraries').insert({
            id: itinerary.id,
            trip_id: tripId,
            title: itinerary.title,
            summary: itinerary.summary,
            language: itinerary.language,
            days_json: JSON.stringify(itinerary.days),
            created_at: itinerary.createdAt,
        })
    } catch (err) {
        console.error('[MUSE] Failed to save itinerary:', err)
        // Non-fatal — itinerary still returned to user
    }
}
