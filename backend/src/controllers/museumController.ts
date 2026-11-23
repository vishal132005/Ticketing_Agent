import { Request, Response, NextFunction } from 'express'
import { z } from 'zod'
import { museumDiscoveryService } from '../services/museumDiscoveryService'
import { ApiError } from '../middleware/errorHandler'

// ─── Schemas (unchanged — frontend contract preserved) ─────────────────────────
export const nearbyQuerySchema = z.object({
    lat: z.string().transform(Number).pipe(z.number().min(-90).max(90)),
    lng: z.string().transform(Number).pipe(z.number().min(-180).max(180)),
    radius: z.string().optional().transform(v => Number(v ?? '5000')).pipe(z.number().min(100).max(50000)),
    limit: z.string().optional().transform(v => Number(v ?? '12')).pipe(z.number().min(1).max(30)),
})

export const searchQuerySchema = z.object({
    q: z.string().min(1).max(200),
    lat: z.string().optional().transform(v => v !== undefined ? Number(v) : undefined).pipe(z.number().min(-90).max(90).optional()),
    lng: z.string().optional().transform(v => v !== undefined ? Number(v) : undefined).pipe(z.number().min(-180).max(180).optional()),
    limit: z.string().optional().transform(v => Number(v ?? '12')).pipe(z.number().min(1).max(30)),
})

// ─── Handlers ──────────────────────────────────────────

export async function getNearbyMuseums(req: Request, res: Response, next: NextFunction) {
    try {
        // res.locals.query is pre-validated by validateQuery middleware
        const { lat, lng, radius, limit } = (res.locals['query'] ?? nearbyQuerySchema.parse(req.query)) as z.infer<typeof nearbyQuerySchema>

        const result = await museumDiscoveryService.getNearbyMuseums(lat, lng, radius, limit)

        res.json({
            museums: result.museums,
            total: result.museums.length,
            attribution: result.attribution,
        })
    } catch (err) {
        next(err)
    }
}

export async function searchMuseums(req: Request, res: Response, next: NextFunction) {
    const startMs = Date.now()
    console.log(`\n[MUSEUM SEARCH START]\nquery=${req.query['q'] ?? 'unknown'}`)
    try {
        const { q, lat, lng, limit } = (res.locals['query'] ?? searchQuerySchema.parse(req.query)) as z.infer<typeof searchQuerySchema>

        const result = await museumDiscoveryService.searchMuseums(q, lat, lng, limit)

        console.log(`[RESPONSE]\ndurationMs=${Date.now() - startMs}`)
        res.json({
            museums: result.museums,
            total: result.total,
            searchScope: result.searchScope,
            attribution: result.attribution,
        })
    } catch (err: any) {
        console.error(
            `[MUSEUM SEARCH ERROR]\n  query=${req.query['q'] ?? 'unknown'}\n  status=${err?.statusCode || err?.status || 500}\n  code=${err?.code || err?.message}\n  message=${err?.message}`
        )
        next(err)
    }
}

export async function getMuseumById(req: Request, res: Response, next: NextFunction) {
    try {
        const id = req.params['id'] as string
        if (!id) throw new ApiError('MISSING_ID', 'Museum ID is required', 400)

        const museum = await museumDiscoveryService.getMuseumDetails(id)

        res.json({
            museum,
            attribution: '© Geoapify | © OpenStreetMap contributors',
        })
    } catch (err) {
        // Map named error codes to HTTP status
        const e = err as Error & { statusCode?: number; message?: string }
        if (e.message === 'MUSEUM_NOT_FOUND') {
            return next(new ApiError('MUSEUM_NOT_FOUND', 'Museum not found', 404))
        }
        if (e.message === 'INVALID_OSM_ID' || e.message === 'INVALID_OSM_TYPE' || e.message === 'INVALID_MUSEUM_ID') {
            return next(new ApiError('INVALID_MUSEUM_ID', 'Invalid museum ID format', 400))
        }
        next(err)
    }
}

