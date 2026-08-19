import { v4 as uuidv4 } from 'uuid'
import supabase from '../config/supabase'
import { ApiError } from '../middleware/errorHandler'

export interface PendingConfirmation {
    id: string
    museumId: string
    museumName: string
    date: string
    time: string
    ticketCount: number
    ticketType: string
    pricePerTicket: number
    totalAmount: number
    userId?: string
    expiresAt: string
}

// In-memory store for pending confirmations (TTL: 5 minutes)
// Could use Redis in production
const pendingConfirmations = new Map<string, PendingConfirmation>()

export async function createPendingConfirmation(data: Omit<PendingConfirmation, 'id' | 'expiresAt'>): Promise<string> {
    const id = uuidv4()
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString() // 5 min TTL

    pendingConfirmations.set(id, { ...data, id, expiresAt })

    // Clean expired entries
    for (const [key, val] of pendingConfirmations.entries()) {
        if (new Date(val.expiresAt) < new Date()) pendingConfirmations.delete(key)
    }

    return id
}

export async function createBookingFromConfirmation(pendingId: string, userId: string) {
    const pending = pendingConfirmations.get(pendingId)
    if (!pending) throw new ApiError('BOOKING_EXPIRED', 'Booking confirmation expired. Please try again.', 400)
    if (new Date(pending.expiresAt) < new Date()) {
        pendingConfirmations.delete(pendingId)
        throw new ApiError('BOOKING_EXPIRED', 'Booking confirmation has expired.', 400)
    }

    // Create booking in Supabase
    const bookingId = uuidv4()
    const bookingRef = `MUSE-${Date.now().toString(36).toUpperCase()}`

    const { data: booking, error } = await supabase
        .from('bookings')
        .insert({
            id: bookingId,
            user_id: userId,
            museum_id: pending.museumId,
            museum_name: pending.museumName,
            booking_reference: bookingRef,
            visit_date: pending.date,
            visit_time: pending.time,
            visitor_count: pending.ticketCount,
            ticket_type: pending.ticketType,
            amount: pending.totalAmount,
            currency: 'INR',
            status: 'pending_payment',
        })
        .select()
        .single()

    if (error) throw new ApiError('BOOKING_FAILED', `Failed to create booking: ${error.message}`, 500)

    // Remove pending confirmation
    pendingConfirmations.delete(pendingId)

    return {
        bookingId: booking.id,
        bookingReference: bookingRef,
        status: 'pending_payment',
        museumName: pending.museumName,
        visitDate: pending.date,
        visitTime: pending.time,
        ticketCount: pending.ticketCount,
        totalAmount: pending.totalAmount,
        currency: 'INR',
        paymentRequired: true,
    }
}

export async function getUserBookings(userId: string) {
    const { data, error } = await supabase
        .from('bookings')
        .select('*, tickets(*)')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })

    if (error) throw new ApiError('FETCH_FAILED', 'Failed to fetch bookings', 500)
    return data ?? []
}

export async function getBookingById(bookingId: string, userId: string) {
    const { data, error } = await supabase
        .from('bookings')
        .select('*, tickets(*)')
        .eq('id', bookingId)
        .eq('user_id', userId)
        .single()

    if (error || !data) throw new ApiError('BOOKING_NOT_FOUND', 'Booking not found', 404)
    return data
}
