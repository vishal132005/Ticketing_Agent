/**
 * Safe OAuth redirect URL and return-to path helpers for MUSE.
 */

/**
 * Returns the exact, deterministic base redirect URL for Supabase OAuth.
 * Defaults to the current window.location.origin with trailing slash.
 */
export function getOAuthRedirectUrl(): string {
    if (typeof window === 'undefined') return 'http://localhost:5173/'
    const origin = window.location.origin
    // Ensure trailing slash for consistent Supabase URL matching
    return origin.endsWith('/') ? origin : `${origin}/`
}

/**
 * Validates and sanitizes a return-to path to prevent open redirect vulnerabilities.
 * Only allows relative paths starting with a single '/' and rejects protocols or double slashes.
 *
 * Safe: '/nearby', '/museums/osm:123', '/chat?museumId=1', '/plan'
 * Unsafe: 'https://evil.com', '//evil.com', 'javascript:alert(1)', 'data:...'
 */
export function getSafeReturnPath(path?: string | null): string {
    if (!path || typeof path !== 'string') return '/'
    const trimmed = path.trim()
    // Must start with exactly one '/' and not '//'
    if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/'
    // Must not contain a protocol scheme (e.g. "http:", "javascript:")
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) return '/'
    // Prevent backslash directory traversal / evasion
    if (trimmed.includes('\\')) return '/'
    return trimmed
}

const RETURN_TO_KEY = 'muse_auth_return_to'

/**
 * Safely saves the current relative path in sessionStorage before OAuth redirect.
 */
export function storeReturnToPath(path?: string | null): void {
    if (typeof window === 'undefined') return
    const safePath = getSafeReturnPath(path ?? (window.location.pathname + window.location.search))
    if (safePath !== '/') {
        sessionStorage.setItem(RETURN_TO_KEY, safePath)
    } else {
        sessionStorage.removeItem(RETURN_TO_KEY)
    }
}

/**
 * Retrieves and clears the stored return-to path.
 */
export function consumeReturnToPath(): string {
    if (typeof window === 'undefined') return '/'
    try {
        const stored = sessionStorage.getItem(RETURN_TO_KEY)
        sessionStorage.removeItem(RETURN_TO_KEY)
        return getSafeReturnPath(stored)
    } catch {
        return '/'
    }
}
