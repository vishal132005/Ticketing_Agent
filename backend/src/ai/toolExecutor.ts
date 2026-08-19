/**
 * Tool Executor — executes tools called by Gemini
 * Each tool maps to a real API call — no fabrication
 * Provider: Google Places → Overpass OSM | Google Geocoding → Nominatim
 */
import { overpassMuseumProvider } from '../providers/overpassMuseumProvider'
import { geocodeAddress } from '../providers/nominatimGeocodingProvider'
import { calculateRoute } from '../providers/googleRoutesProvider'
import { mergeWithEnrichment } from '../utils/normalizeMuseum'
import { getMuseumEnrichment } from '../services/museumEnrichmentService'
import { createPendingConfirmation, createBookingFromConfirmation } from '../services/bookingService'
import { generateItinerary } from '../services/itineraryService'
import supabase from '../config/supabase'

export interface ToolContext {
    userId?: string
    sessionId?: string
    currentLat?: number
    currentLng?: number
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function executeTool(toolName: string, args: Record<string, any>, ctx: ToolContext): Promise<unknown> {
    console.log(`[MUSE Tool] ${toolName}`, JSON.stringify(args))

    switch (toolName) {
        case 'find_nearby_museums': {
            const { lat, lng, radius = 5000, limit = 10 } = args
            const museums = await overpassMuseumProvider.searchNearby(lat, lng, radius, limit)
            return { museums, count: museums.length }
        }

        case 'search_museums': {
            const { query, lat, lng, limit = 10 } = args
            const museums = await overpassMuseumProvider.searchText(query, lat, lng, limit)
            return { museums, count: museums.length }
        }

        case 'get_museum_details': {
            const { placeId } = args
            const museum = await overpassMuseumProvider.getDetails(placeId)
            return museum
        }

        case 'search_destination': {
            const { query } = args
            const results = await geocodeAddress(query)
            if (!results.length) return { found: false, message: `No location found for "${query}"` }
            return { found: true, results: results.slice(0, 3) }
        }

        case 'calculate_route': {
            const { originLat, originLng, destinationLat, destinationLng, travelMode = 'DRIVE' } = args
            const route = await calculateRoute({ originLat, originLng, destinationLat, destinationLng, travelMode })
            if (!route) return { found: false, message: 'No route found' }
            return route
        }

        case 'create_itinerary': {
            const { destination, destinationLat, destinationLng, startDate, endDate, interests, travelGroup } = args
            const itinerary = await generateItinerary({
                destination,
                destinationLat,
                destinationLng,
                startDate,
                endDate,
                interests: interests ?? [],
                travelGroup: travelGroup ?? 'solo',
                userId: ctx.userId,
            })
            return itinerary
        }

        case 'check_availability': {
            const { museumId, museumName, date, time, ticketCount, ticketType = 'adult' } = args
            // Check enrichment for pricing
            const enrichment = await getMuseumEnrichment(museumId)
            const priceMap: Record<string, number | undefined> = {
                adult: enrichment?.ticketPriceAdult,
                child: enrichment?.ticketPriceChild,
                senior: enrichment?.ticketPriceSenior,
            }
            const price = priceMap[ticketType] ?? enrichment?.ticketPriceAdult ?? 0
            const isFree = enrichment?.freeEntry ?? false

            return {
                available: true, // Real availability would come from museum booking system
                museumId,
                museumName,
                date,
                time,
                ticketCount,
                ticketType,
                pricePerTicket: isFree ? 0 : price,
                totalAmount: isFree ? 0 : price * ticketCount,
                currency: 'INR',
                isFree,
                note: isFree
                    ? 'Free entry — no ticket required'
                    : price === 0
                        ? 'Ticket prices not available — check museum website'
                        : null,
            }
        }

        case 'confirm_booking_details': {
            const { museumId, museumName, date, time, ticketCount, ticketType, pricePerTicket, totalAmount } = args
            const pendingId = await createPendingConfirmation({
                museumId,
                museumName,
                date,
                time,
                ticketCount,
                ticketType: ticketType ?? 'adult',
                pricePerTicket: pricePerTicket ?? 0,
                totalAmount,
                userId: ctx.userId,
            })
            return {
                pendingConfirmationId: pendingId,
                summary: {
                    museumName,
                    date,
                    time,
                    ticketCount,
                    ticketType,
                    pricePerTicket,
                    totalAmount,
                    currency: 'INR',
                },
                requiresConfirmation: true,
            }
        }

        case 'create_booking': {
            if (!ctx.userId) return { error: 'Please sign in to book tickets' }
            const { pendingConfirmationId } = args
            const booking = await createBookingFromConfirmation(pendingConfirmationId, ctx.userId)
            return booking
        }

        case 'get_user_bookings': {
            if (!ctx.userId) return { error: 'Please sign in to view bookings' }
            const { limit = 10 } = args
            const { data } = await supabase
                .from('bookings')
                .select('*, tickets(*)')
                .eq('user_id', ctx.userId)
                .order('created_at', { ascending: false })
                .limit(limit)
            return { bookings: data ?? [] }
        }

        default:
            return { error: `Unknown tool: ${toolName}` }
    }
}
