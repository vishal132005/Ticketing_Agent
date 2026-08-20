import { Router } from 'express'
import { getBookings, getBooking, payBooking } from '../controllers/bookingController'

const router = Router()

router.get('/', getBookings)
router.get('/:id', getBooking)
router.post('/:id/pay', payBooking)

export default router

