import { Request, Response, NextFunction } from 'express'
import { z } from 'zod'
import { overpassMuseumProvider } from '../providers/overpassMuseumProvider'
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

        const museums = await overpassMuseumProvider.searchNearby(lat, lng, radius, limit)

        res.json({
            museums,
            total: museums.length,
            attribution: '© OpenStreetMap contributors',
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

        const museums = await overpassMuseumProvider.searchText(q, lat, lng, limit)

        // Detect overbroad query with no geographic context
        const isBroadQuery = museums.length === 0 && lat === undefined && lng === undefined
        const geoHint = q.replace(/\bmuseums?\b/gi, '').replace(/\bin\b/gi, '').trim()
        const broadTerms = ['india', 'world', 'global', 'all', 'everywhere', '']
        const needsLocation = isBroadQuery && broadTerms.includes(geoHint.toLowerCase())

        console.log(`[RESPONSE]\ndurationMs=${Date.now() - startMs}`)
        res.json({
            museums,
            total: museums.length,
            searchScope: needsLocation ? 'location_required' : 'local',
            attribution: '© OpenStreetMap contributors',
        })
    } catch (err: any) {
        console.error(
            `[MUSEUM SEARCH ERROR]\n  query=${req.query['q'] ?? 'unknown'}\n  provider=Overpass/Nominatim\n  status=${err?.statusCode || err?.status || 500}\n  code=${err?.code || err?.message}\n  message=${err?.message}`
        )
        next(err)
    }
}

export async function getMuseumById(req: Request, res: Response, next: NextFunction) {
    try {
        const id = req.params['id'] as string
        if (!id) throw new ApiError('MISSING_ID', 'Museum ID is required', 400)

        const museum = await overpassMuseumProvider.getDetails(id)

        res.json({
            museum,
            attribution: '© OpenStreetMap contributors',
        })
    } catch (err) {
        // Map named error codes to HTTP status
        const e = err as Error & { statusCode?: number; message?: string }
        if (e.message === 'MUSEUM_NOT_FOUND') {
            return next(new ApiError('MUSEUM_NOT_FOUND', 'Museum not found', 404))
        }
        if (e.message === 'INVALID_OSM_ID' || e.message === 'INVALID_OSM_TYPE') {
            return next(new ApiError('INVALID_MUSEUM_ID', 'Invalid museum ID format', 400))
        }
        next(err)
    }
}
