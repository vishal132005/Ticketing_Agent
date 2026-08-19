/**
 * Tiny in-memory TTL cache — shared by OSM providers.
 * No Redis. Suitable for hackathon/demo scale.
 * Default TTL: 10 minutes.
 */

interface CacheEntry<T> {
    value: T
    expiresAt: number
}

export class SimpleCache<T> {
    private store = new Map<string, CacheEntry<T>>()
    private readonly ttlMs: number

    constructor(ttlMinutes = 10) {
        this.ttlMs = ttlMinutes * 60 * 1000
    }

    get(key: string): T | undefined {
        const entry = this.store.get(key)
        if (!entry) return undefined
        if (Date.now() > entry.expiresAt) {
            this.store.delete(key)
            return undefined
        }
        return entry.value
    }

    set(key: string, value: T): void {
        // Evict expired entries periodically (keep size bounded)
        if (this.store.size > 500) this.evict()
        this.store.set(key, { value, expiresAt: Date.now() + this.ttlMs })
    }

    private evict(): void {
        const now = Date.now()
        for (const [k, v] of this.store.entries()) {
            if (now > v.expiresAt) this.store.delete(k)
        }
    }
}

/** Round a coordinate to ~1 km grid for cache key stability */
export function roundCoord(coord: number, precision = 2): string {
    return coord.toFixed(precision)
}
