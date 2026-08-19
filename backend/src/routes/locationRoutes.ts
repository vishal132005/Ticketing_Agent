import { Router } from 'express'
import { validateQuery } from '../middleware/validate'
import { searchLocation, reverseGeocodeHandler, locationSearchSchema, locationReverseSchema } from '../controllers/locationController'

const router = Router()

router.get('/search', validateQuery(locationSearchSchema), searchLocation)
router.get('/reverse', validateQuery(locationReverseSchema), reverseGeocodeHandler)

export default router
