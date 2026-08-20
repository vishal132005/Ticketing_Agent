import { overpassMuseumProvider } from '../providers/overpassMuseumProvider'
import { geocodeAddress } from '../providers/nominatimGeocodingProvider'
import { calculateRoute } from '../providers/googleRoutesProvider'
import { getMuseumEnrichment } from '../services/museumEnrichmentService'
import { createPendingConfirmation, createBookingFromConfirmation } from '../services/bookingService'
import { generateItinerary } from '../services/itineraryService'
import { planTripExtras } from './mcpClient'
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
            const {
                museumId,
                museumName,
                date,
                time,
                ticketCount = 1,
                ticketCategory = 'gate',
                adultCount,
                childCount,
                studentCount,
                seniorCount,
            } = args

            // 1. Fetch museum pricing from DB enrichment
            const enrichment = await getMuseumEnrichment(museumId)
            const isFree = enrichment?.freeEntry ?? false

            const baseAdultPrice = enrichment?.ticketPriceAdult ?? 200
            const baseChildPrice = enrichment?.ticketPriceChild ?? 50
            const baseSeniorPrice = enrichment?.ticketPriceSenior ?? 100
            const baseStudentPrice = Math.round(baseAdultPrice * 0.5) // 50% concession for students

            // Additional category surcharge
            const surchargeMap: Record<string, number> = {
                gate: 0,
                exhibition: 50,
                tour: 100,
                workshop: 150,
            }
            const categoryFee = surchargeMap[ticketCategory] ?? 0

            // Determine headcount breakdown
            let aCount = adultCount ?? 0
            let cCount = childCount ?? 0
            let sCount = studentCount ?? 0
            let snCount = seniorCount ?? 0

            if (!aCount && !cCount && !sCount && !snCount) {
                // Default to all adults if no breakdown supplied
                aCount = ticketCount
            }

            const totalHeadcount = aCount + cCount + sCount + snCount

            // Calculate transparent prices
            const adultTotal = (baseAdultPrice + categoryFee) * aCount
            const childTotal = (baseChildPrice + categoryFee) * cCount
            const studentTotal = (baseStudentPrice + categoryFee) * sCount
            const seniorTotal = (baseSeniorPrice + categoryFee) * snCount

            const grandTotal = isFree ? 0 : adultTotal + childTotal + studentTotal + seniorTotal

            const breakdownParts: string[] = []
            if (aCount > 0) breakdownParts.push(`${aCount} Adult(s) @ ₹${baseAdultPrice + categoryFee}`)
            if (cCount > 0) breakdownParts.push(`${cCount} Child(ren) @ ₹${baseChildPrice + categoryFee}`)
            if (sCount > 0) breakdownParts.push(`${sCount} Student(s) @ ₹${baseStudentPrice + categoryFee}`)
            if (snCount > 0) breakdownParts.push(`${snCount} Senior(s) @ ₹${baseSeniorPrice + categoryFee}`)

            const priceBreakdownStr = isFree
                ? 'Free Entry'
                : `${breakdownParts.join(', ')} — Total: ₹${grandTotal}`

            // Validate slot & capacity
            const visitHour = parseInt(time?.split(':')[0] ?? '10', 10)
            const isWithinOperatingHours = visitHour >= 9 && visitHour < 18

            return {
                available: isWithinOperatingHours,
                museumId,
                museumName,
                date,
                time,
                ticketCount: totalHeadcount,
                ticketCategory,
                breakdown: {
                    adults: aCount,
                    children: cCount,
                    students: sCount,
                    seniors: snCount,
                },
                totalAmount: grandTotal,
                priceBreakdownStr,
                currency: 'INR',
                isFree,
                note: !isWithinOperatingHours
                    ? 'Selected time is outside standard operating hours (09:00 - 18:00)'
                    : isFree
                        ? 'Free entry — no ticket charge'
                        : null,
            }
        }

        case 'confirm_booking_details': {
            const {
                museumId,
                museumName,
                date,
                time,
                ticketCount,
                ticketCategory = 'gate',
                adultCount = 1,
                childCount = 0,
                studentCount = 0,
                seniorCount = 0,
                totalAmount,
                priceBreakdownStr,
            } = args

            const pendingId = await createPendingConfirmation({
                museumId,
                museumName,
                date,
                time,
                ticketCount,
                ticketType: ticketCategory,
                pricePerTicket: ticketCount > 0 ? Math.round(totalAmount / ticketCount) : 0,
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
                    ticketCategory,
                    breakdown: {
                        adults: adultCount,
                        children: childCount,
                        students: studentCount,
                        seniors: seniorCount,
                    },
                    totalAmount,
                    priceBreakdownStr: priceBreakdownStr ?? `${ticketCount} Ticket(s) — Total: ₹${totalAmount}`,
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

        case 'get_trip_extras': {
            const { lat, lng, date } = args
            const extras = await planTripExtras({ lat, lng, date })
            return extras ?? { nearbyPlaces: [], weather: undefined }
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

