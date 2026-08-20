import { Request, Response, NextFunction } from 'express'
import { z } from 'zod'
import {
    initiateBookingPayment,
    verifyBookingPayment,
    processRazorpayWebhook,
} from '../services/paymentService'
import { ApiError } from '../middleware/errorHandler'

const initiateSchema = z.object({
    bookingId: z.string().uuid('Invalid booking ID format'),
})

const verifySchema = z.object({
    bookingId: z.string().uuid('Invalid booking ID format'),
    razorpayPaymentId: z.string().min(1, 'Razorpay Payment ID is required'),
    razorpayOrderId: z.string().min(1, 'Razorpay Order ID is required'),
    razorpaySignature: z.string().min(1, 'Razorpay Signature is required'),
})

export async function initiatePayment(req: Request, res: Response, next: NextFunction) {
    try {
        const { bookingId } = initiateSchema.parse(req.body)
        const userId = req.user!.id

        const checkoutData = await initiateBookingPayment(bookingId, userId)
        res.json(checkoutData)
    } catch (err) {
        next(err)
    }
}

export async function verifyPayment(req: Request, res: Response, next: NextFunction) {
    try {
        const { bookingId, razorpayPaymentId, razorpayOrderId, razorpaySignature } = verifySchema.parse(req.body)
        const userId = req.user!.id

        const confirmation = await verifyBookingPayment({
            bookingId,
            razorpayPaymentId,
            razorpayOrderId,
            razorpaySignature,
            userId,
        })

        res.json(confirmation)
    } catch (err) {
        next(err)
    }
}

export async function handleWebhook(req: Request, res: Response, next: NextFunction) {
    try {
        const signature = req.headers['x-razorpay-signature'] as string
        if (!signature) {
            throw new ApiError('MISSING_SIGNATURE', 'Missing X-Razorpay-Signature header', 400)
        }

        const rawBody = (req as any).rawBody || JSON.stringify(req.body)
        const result = await processRazorpayWebhook(rawBody, signature, req.body)

        res.status(200).json({ status: 'ok', handled: result.handled, event: result.event })
    } catch (err) {
        next(err)
    }
}
