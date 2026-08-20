import { Router } from 'express'
import {
    initiatePayment,
    verifyPayment,
    handleWebhook,
} from '../controllers/paymentController'
import { requireAuth } from '../middleware/auth'

const router = Router()

// Protected payment endpoints — require verified Supabase user session
router.post('/initiate', requireAuth, initiatePayment)
router.post('/verify', requireAuth, verifyPayment)

// Public Webhook endpoint — secured by Razorpay HMAC signature verification
router.post('/webhook', handleWebhook)

export default router
