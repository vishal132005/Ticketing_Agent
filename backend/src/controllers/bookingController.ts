import { Request, Response, NextFunction } from 'express'
import { getUserBookings, getBookingById, processBookingPayment } from '../services/bookingService'
import { ApiError } from '../middleware/errorHandler'

function extractUserId(req: Request): string | undefined {
    const auth = req.headers.authorization
    if (!auth?.startsWith('Bearer ')) return undefined
    try {
        const payload = JSON.parse(Buffer.from(auth.split('.')[1], 'base64').toString())
        return payload.sub as string | undefined
    } catch { return undefined }
}

export async function getBookings(req: Request, res: Response, next: NextFunction) {
    try {
        const userId = extractUserId(req)
        if (!userId) throw new ApiError('UNAUTHORIZED', 'Sign in to view bookings', 401)
        const bookings = await getUserBookings(userId)
        res.json({ bookings })
    } catch (err) {
        next(err)
    }
}

export async function getBooking(req: Request, res: Response, next: NextFunction) {
    try {
        const userId = extractUserId(req)
        if (!userId) throw new ApiError('UNAUTHORIZED', 'Sign in to view booking', 401)
        const booking = await getBookingById(req.params['id'] as string, userId)
        res.json({ booking })
    } catch (err) {
        next(err)
    }
}

export async function payBooking(req: Request, res: Response, next: NextFunction) {
    try {
        const userId = extractUserId(req)
        if (!userId) throw new ApiError('UNAUTHORIZED', 'Sign in to process payment', 401)
        const bookingId = req.params['id'] as string
        const result = await processBookingPayment(bookingId, userId)
        res.json({ success: true, booking: result })
    } catch (err) {
        next(err)
    }
}

