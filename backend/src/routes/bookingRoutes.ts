import { Router } from 'express'
import { getBookings, getBooking, payBooking } from '../controllers/bookingController'
import { requireAuth } from '../middleware/auth'

const router = Router()

// All booking routes require a verified Supabase session
router.get('/', requireAuth, getBookings)
router.get('/:id', requireAuth, getBooking)
router.post('/:id/pay', requireAuth, payBooking)

export default router
