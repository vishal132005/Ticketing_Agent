import { Request, Response, NextFunction } from 'express'
import { ZodSchema } from 'zod'
import { ApiError } from './errorHandler'
import { env } from '../config/env'

export function validateQuery(schema: ZodSchema) {
    return (req: Request, res: Response, next: NextFunction) => {
        const result = schema.safeParse(req.query)
        if (!result.success) {
            if (env.isDev) {
                console.warn('[MUSE Validate] Query validation failed:',
                    JSON.stringify(result.error.flatten().fieldErrors, null, 2))
            }
            return next(new ApiError('INVALID_QUERY', 'Invalid query parameters', 422, result.error.flatten()))
        }
        // Express 5: req.query is a getter — store parsed/typed data in res.locals
        res.locals['query'] = result.data
        next()
    }
}

export function validateBody(schema: ZodSchema) {
    return (req: Request, _res: Response, next: NextFunction) => {
        const result = schema.safeParse(req.body)
        if (!result.success) {
            if (env.isDev) {
                console.warn('[MUSE Validate] Body validation failed:',
                    JSON.stringify(result.error.flatten().fieldErrors, null, 2))
            }
            return next(new ApiError('INVALID_BODY', 'Invalid request body', 422, result.error.flatten()))
        }
        req.body = result.data
        next()
    }
}
