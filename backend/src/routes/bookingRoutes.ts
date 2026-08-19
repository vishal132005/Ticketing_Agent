import { Router } from 'express'
import { getBookings, getBooking } from '../controllers/bookingController'

const router = Router()

router.get('/', getBookings)
router.get('/:id', getBooking)

export default router
