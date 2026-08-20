import apiClient from './apiClient'
import type { PaymentInitiateResponse, PaymentVerifyResponse } from '@/types'

declare global {
    interface Window {
        Razorpay: any
    }
}

/**
 * Dynamically loads the Razorpay Standard Checkout SDK
 */
export async function loadRazorpayCheckoutScript(): Promise<boolean> {
    if (typeof window !== 'undefined' && window.Razorpay) {
        return true
    }

    return new Promise(resolve => {
        const script = document.createElement('script')
        script.src = 'https://checkout.razorpay.com/v1/checkout.js'
        script.async = true
        script.onload = () => resolve(true)
        script.onerror = () => {
            console.error('[MUSE Payment] Failed to load Razorpay checkout SDK script')
            resolve(false)
        }
        document.body.appendChild(script)
    })
}

export const paymentService = {
    /**
     * Initiates a payment session on the backend, generating a server-verified Razorpay Order ID.
     */
    async initiatePayment(bookingId: string): Promise<PaymentInitiateResponse> {
        const res = await apiClient.post<PaymentInitiateResponse>('/payments/initiate', {
            bookingId,
        })
        return res.data
    },

    /**
     * Sends payment authorization credentials from Razorpay handler to backend for HMAC signature verification.
     */
    async verifyPayment(params: {
        bookingId: string
        razorpayPaymentId: string
        razorpayOrderId: string
        razorpaySignature: string
    }): Promise<PaymentVerifyResponse> {
        const res = await apiClient.post<PaymentVerifyResponse>('/payments/verify', params)
        return res.data
    },

    /**
     * Full Razorpay test checkout launcher.
     * 1. Loads SDK
     * 2. Initiates order with backend
     * 3. Opens Razorpay modal
     * 4. Verifies signature on server
     */
    async openCheckout(params: {
        bookingId: string
        museumName?: string
        onSuccess: (result: PaymentVerifyResponse) => void
        onFailure: (error: { message: string; code?: string }) => void
        onDismiss?: () => void
    }): Promise<void> {
        const { bookingId, museumName, onSuccess, onFailure, onDismiss } = params

        const isLoaded = await loadRazorpayCheckoutScript()
        if (!isLoaded) {
            onFailure({ message: 'Unable to load payment gateway SDK. Please check your internet connection.' })
            return
        }

        try {
            const orderData = await this.initiatePayment(bookingId)

            const options = {
                key: orderData.keyId,
                amount: orderData.amount, // in paise
                currency: orderData.currency || 'INR',
                name: 'MUSE Museum Tickets',
                description: `Ticket Booking - ${museumName || orderData.museumName || 'Museum Visit'}`,
                image: '/favicon.ico',
                order_id: orderData.orderId,
                prefill: {
                    name: orderData.prefill?.name || '',
                    email: orderData.prefill?.email || '',
                    contact: orderData.prefill?.contact || '',
                },
                notes: {
                    booking_id: bookingId,
                    booking_reference: orderData.bookingReference,
                },
                theme: {
                    color: '#1A1815', // MUSE Charcoal brand color
                },
                modal: {
                    ondismiss: () => {
                        console.log('[MUSE Payment] Checkout modal dismissed by user')
                        if (onDismiss) onDismiss()
                    },
                },
                handler: async (response: {
                    razorpay_payment_id: string
                    razorpay_order_id: string
                    razorpay_signature: string
                }) => {
                    try {
                        const verified = await paymentService.verifyPayment({
                            bookingId,
                            razorpayPaymentId: response.razorpay_payment_id,
                            razorpayOrderId: response.razorpay_order_id,
                            razorpaySignature: response.razorpay_signature,
                        })
                        onSuccess(verified)
                    } catch (err: any) {
                        const errMsg = err?.response?.data?.error?.message || err?.message || 'Payment signature verification failed'
                        onFailure({ message: errMsg, code: 'VERIFICATION_FAILED' })
                    }
                },
            }

            const rzp = new window.Razorpay(options)
            rzp.on('payment.failed', (response: any) => {
                const reason = response.error?.description || response.error?.reason || 'Payment failed during checkout'
                onFailure({ message: reason, code: response.error?.code || 'PAYMENT_FAILED' })
            })
            rzp.open()
        } catch (err: any) {
            const errMsg = err?.response?.data?.error?.message || err?.message || 'Failed to initiate payment'
            onFailure({ message: errMsg, code: 'INITIATION_FAILED' })
        }
    },
}

export default paymentService
