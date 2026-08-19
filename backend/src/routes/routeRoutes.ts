import { Router } from 'express'
import { validateBody } from '../middleware/validate'
import { calculateRouteHandler, routeBodySchema } from '../controllers/routeController'

const router = Router()

router.post('/calculate', validateBody(routeBodySchema), calculateRouteHandler)

export default router
