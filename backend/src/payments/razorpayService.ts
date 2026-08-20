import Razorpay from 'razorpay'
import crypto from 'crypto'
import { env } from '../config/env'

export interface CreateOrderParams {
    amountInPaise: number
    currency?: string
    receipt?: string
    notes?: Record<string, string>
}

export interface RazorpayOrderResult {
    id: string
    entity: string
    amount: number
    amount_paid: number
    amount_due: number
    currency: string
    receipt?: string
    status: string
    attempts: number
    notes: Record<string, string>
    created_at: number
}

let razorpayInstance: Razorpay | null = null

function getRazorpayInstance(): Razorpay {
    if (!razorpayInstance) {
        if (!env.razorpayKeyId || !env.razorpayKeySecret) {
            throw new Error('Razorpay API keys are not configured in environment variables (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET).')
        }
        razorpayInstance = new Razorpay({
            key_id: env.razorpayKeyId,
            key_secret: env.razorpayKeySecret,
        })
    }
    return razorpayInstance
}

/**
 * Creates an order with Razorpay in test mode.
 * Amount must be supplied in paise (INR × 100).
 */
export async function createRazorpayOrder(params: CreateOrderParams): Promise<RazorpayOrderResult> {
    const razorpay = getRazorpayInstance()

    const orderOptions = {
        amount: params.amountInPaise,
        currency: params.currency || 'INR',
        receipt: params.receipt ? params.receipt.slice(0, 40) : undefined, // Razorpay limit: 40 chars
        notes: params.notes,
    }

    const order = await razorpay.orders.create(orderOptions)
    return order as unknown as RazorpayOrderResult
}

/**
 * Validates Razorpay Payment Signature using HMAC-SHA256 with timing-safe comparison.
 * Formula: HMAC-SHA256(order_id + "|" + payment_id, secret) === signature
 */
export function verifyPaymentSignature(params: {
    orderId: string
    paymentId: string
    signature: string
    secret?: string
}): boolean {
    const secret = params.secret || env.razorpayKeySecret
    if (!secret || !params.orderId || !params.paymentId || !params.signature) {
        return false
    }

    const expectedSignature = crypto
        .createHmac('sha256', secret)
        .update(`${params.orderId}|${params.paymentId}`)
        .digest('hex')

    try {
        const expectedBuf = Buffer.from(expectedSignature, 'utf8')
        const receivedBuf = Buffer.from(params.signature, 'utf8')
        if (expectedBuf.length !== receivedBuf.length) {
            return false
        }
        return crypto.timingSafeEqual(expectedBuf, receivedBuf)
    } catch {
        return false
    }
}

/**
 * Validates Razorpay Webhook Signature using HMAC-SHA256 with timing-safe comparison.
 */
export function verifyWebhookSignature(params: {
    rawBody: string | Buffer
    signature: string
    secret?: string
}): boolean {
    const secret = params.secret || env.razorpayWebhookSecret
    if (!secret || !params.rawBody || !params.signature) {
        return false
    }

    const expectedSignature = crypto
        .createHmac('sha256', secret)
        .update(params.rawBody)
        .digest('hex')

    try {
        const expectedBuf = Buffer.from(expectedSignature, 'utf8')
        const receivedBuf = Buffer.from(params.signature, 'utf8')
        if (expectedBuf.length !== receivedBuf.length) {
            return false
        }
        return crypto.timingSafeEqual(expectedBuf, receivedBuf)
    } catch {
        return false
    }
}
