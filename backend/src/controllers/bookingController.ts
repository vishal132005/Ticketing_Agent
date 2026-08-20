import { Request, Response, NextFunction } from 'express'
import { getUserBookings, getBookingById, processBookingPayment } from '../services/bookingService'
import { ApiError } from '../middleware/errorHandler'

// ─── SECURITY NOTE ─────────────────────────────────────────────
// User identity is derived ONLY from the verified Supabase JWT.
// The requireAuth middleware in auth.ts calls supabase.auth.getUser(jwt)
// server-side and attaches the verified User object to req.user.
// We never decode the raw JWT payload here.
// ───────────────────────────────────────────────────────────────

export async function getBookings(req: Request, res: Response, next: NextFunction) {
    try {
        // req.user is guaranteed by requireAuth middleware
        const userId = req.user!.id
        const bookings = await getUserBookings(userId)
        res.json({ bookings })
    } catch (err) {
        next(err)
    }
}

export async function getBooking(req: Request, res: Response, next: NextFunction) {
    try {
        const userId = req.user!.id
        const booking = await getBookingById(req.params['id'] as string, userId)
        res.json({ booking })
    } catch (err) {
        next(err)
    }
}

export async function payBooking(req: Request, res: Response, next: NextFunction) {
    try {
        const userId = req.user!.id
        const bookingId = req.params['id'] as string
        const result = await processBookingPayment(bookingId, userId)
        res.json({ success: true, booking: result })
    } catch (err) {
        next(err)
    }
}
