import { Router } from 'express'
import { validateQuery } from '../middleware/validate'
import { getNearbyMuseums, searchMuseums, getMuseumById, nearbyQuerySchema, searchQuerySchema } from '../controllers/museumController'

const router = Router()

router.get('/nearby', validateQuery(nearbyQuerySchema), getNearbyMuseums)
router.get('/search', validateQuery(searchQuerySchema), searchMuseums)
router.get('/:id', getMuseumById)

export default router
