import { Router } from 'express'
import { validateBody } from '../middleware/validate'
import {
    analyzeTrip,
    createTrip,
    generateTripItinerary,
    getTrips,
    getTrip,
    analyzeTripSchema,
    createTripSchema,
    generateItinerarySchema,
} from '../controllers/tripController'

const router = Router()

router.post('/analyze', validateBody(analyzeTripSchema), analyzeTrip)
router.post('/', validateBody(createTripSchema), createTrip)
router.post('/itinerary', validateBody(generateItinerarySchema), generateTripItinerary)
router.get('/', getTrips)
router.get('/:id', getTrip)

export default router
