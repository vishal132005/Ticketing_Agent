import { Request, Response, NextFunction } from 'express'
import { z } from 'zod'
import { calculateRoute } from '../providers/googleRoutesProvider'
import { ApiError } from '../middleware/errorHandler'

const routeBodySchema = z.object({
    origin: z.object({ lat: z.number(), lng: z.number() }),
    destination: z.object({ lat: z.number(), lng: z.number() }),
    travelMode: z.enum(['DRIVE', 'WALK', 'BICYCLE', 'TRANSIT']).optional().default('DRIVE'),
    waypoints: z.array(z.object({ lat: z.number(), lng: z.number() })).optional(),
})

export { routeBodySchema }

export async function calculateRouteHandler(req: Request, res: Response, next: NextFunction) {
    try {
        const { origin, destination, travelMode, waypoints } = routeBodySchema.parse(req.body)

        const route = await calculateRoute({
            originLat: origin.lat,
            originLng: origin.lng,
            destinationLat: destination.lat,
            destinationLng: destination.lng,
            travelMode,
            waypoints,
        })

        if (!route) throw new ApiError('ROUTE_NOT_FOUND', 'No route found between these locations', 404)

        res.json({ route })
    } catch (err) {
        next(err)
    }
}
