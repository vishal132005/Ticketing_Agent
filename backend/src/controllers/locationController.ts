import { Request, Response, NextFunction } from 'express'
import { z } from 'zod'
import { geocodeAddress, reverseGeocode } from '../providers/nominatimGeocodingProvider'
import { ApiError } from '../middleware/errorHandler'

// ─── Schemas (unchanged — frontend contract preserved) ─────────────────────────
const searchQuerySchema = z.object({
    q: z.string().min(1).max(200),
})

const reverseQuerySchema = z.object({
    lat: z.string().transform(Number).pipe(z.number().min(-90).max(90)),
    lng: z.string().transform(Number).pipe(z.number().min(-180).max(180)),
})

export { searchQuerySchema as locationSearchSchema, reverseQuerySchema as locationReverseSchema }

// ─── Handlers ──────────────────────────────────────────

export async function searchLocation(req: Request, res: Response, next: NextFunction) {
    try {
        const { q } = searchQuerySchema.parse(req.query)
        const results = await geocodeAddress(q)

        if (results.length === 0) {
            return res.status(422).json({
                error: {
                    code: 'GEOCODE_NO_RESULTS',
                    message: `Could not find location for "${q}"`,
                },
            })
        }

        res.json({
            results,
            attribution: '© OpenStreetMap contributors',
        })
    } catch (err) {
        next(err)
    }
}

export async function reverseGeocodeHandler(req: Request, res: Response, next: NextFunction) {
    try {
        const { lat, lng } = reverseQuerySchema.parse(req.query)
        const location = await reverseGeocode(lat, lng)

        if (!location) throw new ApiError('GEOCODE_FAILED', 'Could not determine location', 404)

        res.json({
            location: {
                type: 'current',
                latitude: lat,
                longitude: lng,
                city: location.city,
                country: location.country,
                address: location.address,
            },
            attribution: '© OpenStreetMap contributors',
        })
    } catch (err) {
        next(err)
    }
}
