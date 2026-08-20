import { Request, Response, NextFunction } from 'express'
import type { User } from '@supabase/supabase-js'
import supabase from '../config/supabase'

// ─── Extend Express Request ────────────────────────────
declare global {
    namespace Express {
        interface Request {
            user?: User
        }
    }
}

/**
 * requireAuth middleware.
 *
 * Extracts the Supabase JWT from the Authorization header and verifies it
 * server-side using supabase.auth.getUser(). This is the ONLY safe way to
 * identify the caller — never decode the JWT payload directly.
 *
 * On success: attaches the verified Supabase User to req.user and calls next().
 * On failure: returns 401 with a JSON error body.
 */
export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
        const authHeader = req.headers.authorization
        if (!authHeader?.startsWith('Bearer ')) {
            res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } })
            return
        }

        const jwt = authHeader.slice(7) // strip "Bearer "

        // Server-side verification — never trust raw JWT payload
        const { data: { user }, error } = await supabase.auth.getUser(jwt)

        if (error || !user) {
            res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid or expired session. Please sign in again.' } })
            return
        }

        req.user = user
        next()
    } catch (err) {
        res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Authentication failed.' } })
    }
}

/**
 * optionalAuth middleware.
 *
 * Attempts to verify the Supabase JWT if present but does NOT reject the
 * request if authentication is missing or invalid. Useful for endpoints that
 * serve both anonymous and authenticated users differently.
 */
export async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
    try {
        const authHeader = req.headers.authorization
        if (authHeader?.startsWith('Bearer ')) {
            const jwt = authHeader.slice(7)
            const { data: { user } } = await supabase.auth.getUser(jwt)
            if (user) req.user = user
        }
    } catch {
        // Silently ignore — optional auth never blocks
    }
    next()
}
