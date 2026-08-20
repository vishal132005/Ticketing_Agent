import { v4 as uuidv4 } from 'uuid'
import QRCode from 'qrcode'
import supabase from '../config/supabase'
import { env } from '../config/env'
import { ApiError } from '../middleware/errorHandler'
import {
    createRazorpayOrder,
    verifyPaymentSignature,
    verifyWebhookSignature,
} from '../payments/razorpayService'

export interface InitiatePaymentResult {
    keyId: string
    orderId: string
    amount: number // in paise
    currency: string
    bookingId: string
    bookingReference: string
    museumName: string
    prefill: {
        name: string
        email: string
        contact: string
    }
}

export interface VerifyPaymentResult {
    success: boolean
    booking: {
        id: string
        bookingId: string
        bookingReference: string
        status: 'confirmed'
        museumId: string
        museumName: string
        visitDate: string
        visitTime?: string
        date: string
        time?: string
        visitorCount: number
        ticketCount: number
        ticketType: string
        amount: number
        totalAmount: number
        currency: string
        paymentId: string
        createdAt: string
        updatedAt: string
    }
    ticket: {
        id: string
        ticketNumber: string
        qrToken: string
        qrDataUrl: string
        status: string
    }
    receipt: {
        receiptNumber: string
        bookingReference: string
        museumName: string
        visitDate: string
        visitTime?: string
        ticketType: string
        visitorCount: number
        amount: number
        currency: string
        paymentId: string
        paymentStatus: string
        paymentMethod: string
        paidAt: string
    }
}

/**
 * Initiates Razorpay checkout order for a pending booking.
 * Derived strictly from verified database state and authenticated user ID.
 */
export async function initiateBookingPayment(bookingId: string, userId: string): Promise<InitiatePaymentResult> {
    // 1. Fetch booking from DB
    const { data: booking, error: bookingErr } = await supabase
        .from('bookings')
        .select('*')
        .eq('id', bookingId)
        .eq('user_id', userId)
        .single()

    if (bookingErr || !booking) {
        throw new ApiError('BOOKING_NOT_FOUND', 'Booking not found or access denied', 404)
    }

    // 2. Validate booking state machine
    if (booking.status === 'confirmed') {
        throw new ApiError('ALREADY_PAID', 'This booking has already been paid and confirmed', 409)
    }
    if (booking.status === 'cancelled' || booking.status === 'refunded' || booking.status === 'used') {
        throw new ApiError('BOOKING_NOT_PAYABLE', `Booking cannot be paid because it is ${booking.status}`, 409)
    }
    if (booking.status !== 'pending_payment') {
        throw new ApiError('INVALID_BOOKING_STATUS', 'Booking is not awaiting payment', 400)
    }

    // 3. Amount validation (server DB is sole authority)
    const amountInInr = Number(booking.amount)
    if (isNaN(amountInInr) || amountInInr < 0) {
        throw new ApiError('INVALID_AMOUNT', 'Invalid booking amount in database', 400)
    }

    // Convert amount to paise (e.g. ₹100 -> 10000 paise)
    const amountInPaise = Math.round(amountInInr * 100)

    if (!env.razorpayKeyId || !env.razorpayKeySecret) {
        throw new ApiError('PAYMENT_CONFIG_ERROR', 'Payment gateway is currently not configured', 503)
    }

    // 4. Create Razorpay Order server-side
    let order
    try {
        order = await createRazorpayOrder({
            amountInPaise,
            currency: booking.currency || 'INR',
            receipt: booking.booking_reference,
            notes: {
                booking_id: booking.id,
                booking_reference: booking.booking_reference,
                user_id: userId,
            },
        })
    } catch (err: any) {
        let errorMsg = 'Unknown Razorpay error'
        let details = ''

        if (err instanceof Error) {
            errorMsg = err.message
        } else if (err && typeof err === 'object' && err.error) {
            errorMsg = err.error.description || err.error.code || 'Razorpay API Error'
            details = `[Code: ${err.error.code}, Status: ${err.statusCode}]`
            console.error('[Razorpay initiate error]', {
                status: err.statusCode,
                code: err.error.code,
                description: err.error.description,
                reason: err.error.reason,
            })
        } else {
            console.error('[Razorpay initiate error - Unknown]', err)
        }
        
        console.error('[MUSE Payment] Failed to create Razorpay order:', errorMsg, details)
        
        let statusCode = 502
        if (err && typeof err === 'object' && err.statusCode) {
            if (err.statusCode === 400) statusCode = 400
            else if (err.statusCode === 401) statusCode = 401
            else if (err.statusCode >= 500) statusCode = 502
        }
        
        throw new ApiError('PAYMENT_GATEWAY_ERROR', `Failed to create payment order: ${errorMsg} ${details}`, statusCode)
    }

    // 5. Store razorpay_order_id against the booking
    await supabase
        .from('bookings')
        .update({
            razorpay_order_id: order.id,
            updated_at: new Date().toISOString(),
        })
        .eq('id', booking.id)

    // 6. Record payment attempt in payments table
    await supabase.from('payments').insert({
        booking_id: booking.id,
        user_id: userId,
        razorpay_order_id: order.id,
        amount: amountInInr,
        currency: booking.currency || 'INR',
        status: 'created',
        gateway: 'razorpay',
    })

    // 7. Fetch user profile for prefill data
    const { data: profile } = await supabase
        .from('profiles')
        .select('full_name, email')
        .eq('id', userId)
        .single()

    return {
        keyId: env.razorpayKeyId,
        orderId: order.id,
        amount: amountInPaise,
        currency: booking.currency || 'INR',
        bookingId: booking.id,
        bookingReference: booking.booking_reference,
        museumName: booking.museum_name,
        prefill: {
            name: profile?.full_name || '',
            email: profile?.email || '',
            contact: '',
        },
    }
}

/**
 * Verifies Razorpay payment signature, updates booking to 'confirmed',
 * issues digital ticket with QR code, and generates receipt.
 * Fully idempotent.
 */
export async function verifyBookingPayment(params: {
    bookingId: string
    razorpayPaymentId: string
    razorpayOrderId: string
    razorpaySignature: string
    userId: string
}): Promise<VerifyPaymentResult> {
    const { bookingId, razorpayPaymentId, razorpayOrderId, razorpaySignature, userId } = params

    if (!bookingId || !razorpayPaymentId || !razorpayOrderId || !razorpaySignature) {
        throw new ApiError('INVALID_PAYLOAD', 'Missing required payment verification parameters', 400)
    }

    // 1. Fetch booking
    const { data: booking, error: bookingErr } = await supabase
        .from('bookings')
        .select('*, tickets(*)')
        .eq('id', bookingId)
        .eq('user_id', userId)
        .single()

    if (bookingErr || !booking) {
        throw new ApiError('BOOKING_NOT_FOUND', 'Booking not found or access denied', 404)
    }

    // 2. Idempotency check: if already confirmed with this payment ID or order ID
    if (booking.status === 'confirmed') {
        const existingTicket = booking.tickets && booking.tickets[0]
        let qrDataUrl = ''
        if (existingTicket) {
            try {
                qrDataUrl = await QRCode.toDataURL(JSON.stringify({
                    ticketNumber: existingTicket.ticket_number,
                    qrToken: existingTicket.qr_token,
                    bookingRef: booking.booking_reference,
                    museumName: booking.museum_name,
                    visitDate: booking.visit_date,
                    visitTime: booking.visit_time,
                    visitorCount: booking.visitor_count,
                }))
            } catch {
                qrDataUrl = ''
            }
        }

        return {
            success: true,
            booking: {
                id: booking.id,
                bookingId: booking.id,
                bookingReference: booking.booking_reference,
                status: 'confirmed',
                museumId: booking.museum_id,
                museumName: booking.museum_name,
                visitDate: booking.visit_date,
                visitTime: booking.visit_time,
                date: booking.visit_date,
                time: booking.visit_time,
                visitorCount: booking.visitor_count,
                ticketCount: booking.visitor_count,
                ticketType: booking.ticket_type,
                amount: Number(booking.amount),
                totalAmount: Number(booking.amount),
                currency: booking.currency,
                paymentId: booking.payment_id || razorpayPaymentId,
                createdAt: booking.created_at,
                updatedAt: booking.updated_at || booking.created_at,
            },
            ticket: {
                id: existingTicket?.id || uuidv4(),
                ticketNumber: existingTicket?.ticket_number || `TKT-${booking.booking_reference}`,
                qrToken: existingTicket?.qr_token || '',
                qrDataUrl,
                status: existingTicket?.status || 'valid',
            },
            receipt: {
                receiptNumber: `RCP-${booking.booking_reference}`,
                bookingReference: booking.booking_reference,
                museumName: booking.museum_name,
                visitDate: booking.visit_date,
                visitTime: booking.visit_time,
                ticketType: booking.ticket_type,
                visitorCount: booking.visitor_count,
                amount: Number(booking.amount),
                currency: booking.currency,
                paymentId: booking.payment_id || razorpayPaymentId,
                paymentStatus: 'captured',
                paymentMethod: 'razorpay_test',
                paidAt: booking.updated_at || booking.created_at,
            },
        }
    }

    // 3. Ensure booking is in pending_payment state
    if (booking.status !== 'pending_payment') {
        throw new ApiError('BOOKING_NOT_PAYABLE', `Booking cannot be verified because status is ${booking.status}`, 409)
    }

    // 4. Verify order ID against DB recorded order ID
    if (booking.razorpay_order_id && booking.razorpay_order_id !== razorpayOrderId) {
        throw new ApiError('ORDER_MISMATCH', 'Razorpay Order ID does not match expected booking order', 400)
    }

    // 5. Server-side HMAC-SHA256 signature verification
    const isValidSignature = verifyPaymentSignature({
        orderId: razorpayOrderId,
        paymentId: razorpayPaymentId,
        signature: razorpaySignature,
    })

    if (!isValidSignature) {
        // Log failure in payments table
        await supabase
            .from('payments')
            .update({
                razorpay_payment_id: razorpayPaymentId,
                razorpay_signature: razorpaySignature,
                status: 'failed',
                error_code: 'SIGNATURE_VERIFICATION_FAILED',
                error_description: 'Payment signature could not be verified by server',
                updated_at: new Date().toISOString(),
            })
            .eq('razorpay_order_id', razorpayOrderId)

        throw new ApiError('PAYMENT_VERIFICATION_FAILED', 'Payment signature verification failed', 400)
    }

    // 6. Signature is valid — transition booking to 'confirmed'
    const nowIso = new Date().toISOString()

    const { error: updateBookingErr } = await supabase
        .from('bookings')
        .update({
            status: 'confirmed',
            payment_id: razorpayPaymentId,
            updated_at: nowIso,
        })
        .eq('id', booking.id)

    if (updateBookingErr) {
        console.error('[MUSE Payment] Failed to update booking status:', updateBookingErr)
        throw new ApiError('BOOKING_UPDATE_FAILED', 'Failed to update booking status', 500)
    }

    // 7. Update payment record to captured
    await supabase
        .from('payments')
        .update({
            razorpay_payment_id: razorpayPaymentId,
            razorpay_signature: razorpaySignature,
            status: 'captured',
            updated_at: nowIso,
        })
        .eq('razorpay_order_id', razorpayOrderId)

    // 8. Generate digital ticket with unique QR token
    const qrToken = uuidv4()
    const ticketNumber = `TKT-${booking.booking_reference}`
    const ticketId = uuidv4()

    await supabase.from('tickets').insert({
        id: ticketId,
        booking_id: booking.id,
        qr_token: qrToken,
        ticket_number: ticketNumber,
        status: 'valid',
    })

    // 9. Generate QR Code image data URL
    let qrDataUrl = ''
    try {
        qrDataUrl = await QRCode.toDataURL(JSON.stringify({
            ticketNumber,
            qrToken,
            bookingRef: booking.booking_reference,
            museumName: booking.museum_name,
            visitDate: booking.visit_date,
            visitTime: booking.visit_time,
            visitorCount: booking.visitor_count,
        }))
    } catch (err) {
        console.warn('[MUSE Payment] Failed to generate QR code data URL:', err)
        qrDataUrl = ''
    }

    // 10. Return structured confirmation, ticket, and receipt
    return {
        success: true,
        booking: {
            id: booking.id,
            bookingId: booking.id,
            bookingReference: booking.booking_reference,
            status: 'confirmed',
            museumId: booking.museum_id,
            museumName: booking.museum_name,
            visitDate: booking.visit_date,
            visitTime: booking.visit_time,
            date: booking.visit_date,
            time: booking.visit_time,
            visitorCount: booking.visitor_count,
            ticketCount: booking.visitor_count,
            ticketType: booking.ticket_type,
            amount: Number(booking.amount),
            totalAmount: Number(booking.amount),
            currency: booking.currency,
            paymentId: razorpayPaymentId,
            createdAt: booking.created_at,
            updatedAt: nowIso,
        },
        ticket: {
            id: ticketId,
            ticketNumber,
            qrToken,
            qrDataUrl,
            status: 'valid',
        },
        receipt: {
            receiptNumber: `RCP-${booking.booking_reference}`,
            bookingReference: booking.booking_reference,
            museumName: booking.museum_name,
            visitDate: booking.visit_date,
            visitTime: booking.visit_time,
            ticketType: booking.ticket_type,
            visitorCount: booking.visitor_count,
            amount: Number(booking.amount),
            currency: booking.currency,
            paymentId: razorpayPaymentId,
            paymentStatus: 'captured',
            paymentMethod: 'razorpay_test',
            paidAt: nowIso,
        },
    }
}

/**
 * Handles incoming Razorpay Webhooks.
 * Validates X-Razorpay-Signature and processes payment events idempotently.
 */
export async function processRazorpayWebhook(rawBody: string | Buffer, signature: string, payload: any): Promise<{ handled: boolean; event?: string }> {
    // 1. Verify webhook signature
    const isValid = verifyWebhookSignature({ rawBody, signature })
    if (!isValid) {
        throw new ApiError('INVALID_WEBHOOK_SIGNATURE', 'Invalid webhook signature', 400)
    }

    const event = payload?.event
    console.log(`[MUSE Webhook] Processing event: ${event}`)

    if (event === 'payment.captured' || event === 'order.paid') {
        const paymentEntity = payload?.payload?.payment?.entity || payload?.payload?.order?.entity
        const razorpayOrderId = paymentEntity?.order_id || paymentEntity?.id
        const razorpayPaymentId = paymentEntity?.id
        const bookingId = paymentEntity?.notes?.booking_id

        if (razorpayOrderId || bookingId) {
            // Find booking
            let query = supabase.from('bookings').select('*, tickets(*)')
            if (bookingId) {
                query = query.eq('id', bookingId)
            } else if (razorpayOrderId) {
                query = query.eq('razorpay_order_id', razorpayOrderId)
            }

            const { data: booking } = await query.maybeSingle()

            if (booking && booking.status === 'pending_payment') {
                const nowIso = new Date().toISOString()
                await supabase
                    .from('bookings')
                    .update({
                        status: 'confirmed',
                        payment_id: razorpayPaymentId,
                        updated_at: nowIso,
                    })
                    .eq('id', booking.id)

                if (!booking.tickets || booking.tickets.length === 0) {
                    await supabase.from('tickets').insert({
                        id: uuidv4(),
                        booking_id: booking.id,
                        qr_token: uuidv4(),
                        ticket_number: `TKT-${booking.booking_reference}`,
                        status: 'valid',
                    })
                }

                await supabase
                    .from('payments')
                    .update({
                        razorpay_payment_id: razorpayPaymentId,
                        status: 'captured',
                        updated_at: nowIso,
                    })
                    .eq('razorpay_order_id', razorpayOrderId)
            }
        }
    } else if (event === 'payment.failed') {
        const paymentEntity = payload?.payload?.payment?.entity
        const razorpayOrderId = paymentEntity?.order_id
        if (razorpayOrderId) {
            await supabase
                .from('payments')
                .update({
                    status: 'failed',
                    error_code: paymentEntity?.error_code || 'PAYMENT_FAILED',
                    error_description: paymentEntity?.error_description || 'Payment failed during checkout',
                    updated_at: new Date().toISOString(),
                })
                .eq('razorpay_order_id', razorpayOrderId)
        }
    }

    return { handled: true, event }
}
