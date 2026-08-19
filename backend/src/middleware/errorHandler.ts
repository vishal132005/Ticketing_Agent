import { Request, Response, NextFunction } from 'express'
import { ZodError } from 'zod'
import { env } from '../config/env'

export interface AppError {
    code: string
    message: string
    details?: unknown
}

export class ApiError extends Error {
    constructor(
        public code: string,
        message: string,
        public statusCode: number = 400,
        public details?: unknown
    ) {
        super(message)
        this.name = 'ApiError'
    }
}

// Named provider error codes → HTTP status map
const PROVIDER_ERROR_MAP: Record<string, number> = {
    OPENSTREETMAP_PROVIDER_UNAVAILABLE: 503,
    GEOCODING_PROVIDER_UNAVAILABLE: 502,
    INVALID_COORDINATES: 400,
    INVALID_OSM_ID: 400,
    INVALID_OSM_TYPE: 400,
    MUSEUM_NOT_FOUND: 404,
    GEOCODE_NO_RESULTS: 422,
}

export function errorHandler(
    err: unknown,
    _req: Request,
    res: Response,
    _next: NextFunction
): void {
    // Known API errors
    if (err instanceof ApiError) {
        res.status(err.statusCode).json({
            error: {
                code: err.code,
                message: err.message,
                ...(env.isDev && err.details ? { details: err.details } : {}),
            },
        })
        return
    }

    // Zod validation errors
    if (err instanceof ZodError) {
        res.status(422).json({
            error: {
                code: 'VALIDATION_ERROR',
                message: 'Invalid request parameters',
                details: env.isDev ? err.flatten() : undefined,
            },
        })
        return
    }

    // Provider errors (OSM/Nominatim) — carry named code as message + optional statusCode
    if (err instanceof Error) {
        const providerStatus = PROVIDER_ERROR_MAP[err.message]
        if (providerStatus) {
            res.status(providerStatus).json({
                error: {
                    code: err.message,
                    message: friendlyProviderMessage(err.message),
                },
            })
            return
        }

        // statusCode property set by providers
        const withStatus = err as Error & { statusCode?: number }
        if (withStatus.statusCode && withStatus.statusCode >= 400 && withStatus.statusCode < 600) {
            res.status(withStatus.statusCode).json({
                error: {
                    code: err.message,
                    message: env.isDev ? err.message : 'External service error',
                },
            })
            return
        }
    }

    // Unknown errors — never expose internals in production
    console.error('[MUSE] Unhandled error:', err)
    const message = err instanceof Error ? err.message : 'An internal server error occurred'
    res.status(500).json({
        error: {
            code: 'INTERNAL_ERROR',
            message: env.isDev ? message : 'An internal server error occurred',
        },
    })
}

function friendlyProviderMessage(code: string): string {
    const messages: Record<string, string> = {
        OPENSTREETMAP_PROVIDER_UNAVAILABLE: 'Museum data service is temporarily unavailable. Please try again shortly.',
        GEOCODING_PROVIDER_UNAVAILABLE: 'Location search is temporarily unavailable. Please try again shortly.',
        INVALID_COORDINATES: 'The provided coordinates are invalid.',
        MUSEUM_NOT_FOUND: 'Museum not found.',
        GEOCODE_NO_RESULTS: 'No location found for the provided query.',
    }
    return messages[code] ?? 'External service error'
}
