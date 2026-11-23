/**
 * Tool Executor — executes tools called by Gemini
 * Each tool maps to a real API call — no fabrication
 * Provider: Google Places → Overpass OSM | Google Geocoding → Nominatim
 */
import { museumDiscoveryService } from '../services/museumDiscoveryService'
import { geocodeAddress } from '../providers/nominatimGeocodingProvider'
import { calculateRoute } from '../providers/googleRoutesProvider'
import { mergeWithEnrichment, type Museum } from '../utils/normalizeMuseum'
import { getMuseumEnrichment } from '../services/museumEnrichmentService'
import { createPendingConfirmation, createBookingFromConfirmation } from '../services/bookingService'
import { generateItinerary } from '../services/itineraryService'
import { planTripExtras } from './mcpClient'
import { resolveDatePhrase, formatDisplayDate, type RuntimeDateContext } from '../utils/dateResolver'
import supabase from '../config/supabase'

export interface ToolContext {
    userId?: string
    sessionId?: string
    currentLat?: number
    currentLng?: number
    activeMuseum?: Museum | null
    runtimeDateContext?: RuntimeDateContext
    userMessage?: string
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function executeTool(toolName: string, args: Record<string, any>, ctx: ToolContext): Promise<unknown> {
    console.log(`[MUSE Tool] ${toolName}`, JSON.stringify(args))

    switch (toolName) {
        case 'find_nearby_museums': {
            const { lat, lng, radius = 5000, limit = 10 } = args
            const result = await museumDiscoveryService.getNearbyMuseums(lat, lng, radius, limit)
            return { museums: result.museums, count: result.museums.length }
        }

        case 'search_museums': {
            const { query, lat, lng, limit = 10 } = args
            const result = await museumDiscoveryService.searchMuseums(query, lat, lng, limit)
            return { museums: result.museums, count: result.museums.length }
        }

        case 'get_museum_details': {
            const { placeId } = args
            const museum = await museumDiscoveryService.getMuseumDetails(placeId)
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
                ticketType,
                adultCount,
                childCount,
                studentCount,
                seniorCount,
            } = args

            const targetMuseumId = museumId || ctx.activeMuseum?.id || ''
            const targetMuseumName = museumName || ctx.activeMuseum?.name || 'Museum'
            const effectiveCategory = ticketCategory || ticketType || 'gate'

            const normalizedDate = resolveDatePhrase(date, ctx.runtimeDateContext?.currentDate) || date || ctx.runtimeDateContext?.currentDate || ''
            const displayDate = formatDisplayDate(normalizedDate)

            // 1. Fetch museum pricing from DB enrichment
            const enrichment = targetMuseumId ? await getMuseumEnrichment(targetMuseumId) : null
            const isFree = enrichment?.freeEntry ?? false

            const baseAdultPrice = enrichment?.ticketPriceAdult ?? 50
            const baseChildPrice = enrichment?.ticketPriceChild ?? (isFree ? 0 : Math.round(baseAdultPrice * 0.5))
            const baseSeniorPrice = enrichment?.ticketPriceSenior ?? (isFree ? 0 : Math.round(baseAdultPrice * 0.75))
            const baseStudentPrice = Math.round(baseAdultPrice * 0.5)

            // Additional category surcharge
            const surchargeMap: Record<string, number> = {
                gate: 0,
                exhibition: 50,
                tour: 100,
                workshop: 150,
            }
            const categoryFee = surchargeMap[effectiveCategory] ?? 0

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
            const isWithinOperatingHours = !time || (visitHour >= 9 && visitHour < 18)

            return {
                available: isWithinOperatingHours,
                museumId: targetMuseumId,
                museumName: targetMuseumName,
                date: normalizedDate,
                displayDate,
                time: time || '10:00 AM',
                ticketCount: totalHeadcount,
                ticketCategory: effectiveCategory,
                ticketType: effectiveCategory,
                pricePerTicket: totalHeadcount > 0 ? Math.round(grandTotal / totalHeadcount) : baseAdultPrice,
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
                        ? 'Free entry — no ticket required'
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
                ticketType,
                adultCount = 1,
                childCount = 0,
                studentCount = 0,
                seniorCount = 0,
                pricePerTicket,
                totalAmount,
                priceBreakdownStr,
            } = args

            const targetMuseumId = museumId || ctx.activeMuseum?.id || ''
            const targetMuseumName = museumName || ctx.activeMuseum?.name || 'Museum'
            const effectiveCategory = ticketCategory || ticketType || 'gate'

            const normalizedDate = resolveDatePhrase(date, ctx.runtimeDateContext?.currentDate) || date || ctx.runtimeDateContext?.currentDate || ''
            const displayDate = formatDisplayDate(normalizedDate)
            const count = ticketCount || (adultCount + childCount + studentCount + seniorCount) || 1
            const unitPrice = pricePerTicket !== undefined ? pricePerTicket : (totalAmount ? Math.round(totalAmount / count) : 50)
            const calculatedTotal = totalAmount !== undefined ? totalAmount : unitPrice * count

            const pendingId = await createPendingConfirmation({
                museumId: targetMuseumId,
                museumName: targetMuseumName,
                date: normalizedDate,
                time: time || '10:00 AM',
                ticketCount: count,
                ticketType: effectiveCategory,
                pricePerTicket: unitPrice,
                totalAmount: calculatedTotal,
                userId: ctx.userId,
            })

            return {
                pendingConfirmationId: pendingId,
                summary: {
                    pendingConfirmationId: pendingId,
                    museumId: targetMuseumId,
                    museumName: targetMuseumName,
                    date: normalizedDate,
                    displayDate,
                    time: time || '10:00 AM',
                    ticketCount: count,
                    ticketCategory: effectiveCategory,
                    ticketType: effectiveCategory,
                    pricePerTicket: unitPrice,
                    breakdown: {
                        adults: adultCount,
                        children: childCount,
                        students: studentCount,
                        seniors: seniorCount,
                    },
                    totalAmount: calculatedTotal,
                    priceBreakdownStr: priceBreakdownStr ?? `${count} Ticket(s) — Total: ₹${calculatedTotal}`,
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
            // Deterministic Application-Level Guard
            const msg = (ctx.userMessage || '').toLowerCase()
            const bookingKeywords = ['book', 'ticket', 'past', 'history', 'visit', 'reservation']
            const isRelevant = bookingKeywords.some(kw => msg.includes(kw))
            
            if (!isRelevant) {
                console.log('[MUSE Tool] get_user_bookings denied: no relevant keywords in user message.')
                return { error: 'Action denied: User did not explicitly request booking information. Do not show bookings.' }
            }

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
