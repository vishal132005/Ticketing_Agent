import { env } from '../config/env'
import { GoogleGenerativeAI } from '@google/generative-ai'

export type GeminiErrorType =
    | 'AUTH_ERROR'
    | 'RATE_LIMIT'
    | 'QUOTA_ERROR'
    | 'TEMPORARY_SERVER_ERROR'
    | 'NETWORK_ERROR'
    | 'INVALID_REQUEST'
    | 'MODEL_NOT_FOUND'
    | 'SAFETY_BLOCK'
    | 'UNKNOWN'

export interface GeminiKeyState {
    key: string
    index: number
    configured: boolean
    consecutiveFailures: number
    cooldownUntil?: number
    lastUsedAt?: number
    lastFailureAt?: number
    lastFailureType?: GeminiErrorType
}

export class GeminiKeyManager {
    private keys: GeminiKeyState[] = []
    private currentIndex: number = 0

    constructor() {
        if (!env.geminiKeys || env.geminiKeys.length === 0) {
            throw new Error('[GeminiKeyManager] No Gemini API keys configured. Set GEMINI_API_KEY_1... in .env')
        }

        this.keys = env.geminiKeys.map((k, index) => ({
            key: k,
            index,
            configured: true,
            consecutiveFailures: 0
        }))

        console.log(`[GEMINI STATUS] configuredKeys=${this.keys.length} healthyKeys=${this.keys.length} selectedKeySlot=0`)
    }

    public getStatus() {
        const now = Date.now()
        const healthy = this.keys.filter(k => !k.cooldownUntil || k.cooldownUntil < now).length
        return {
            totalKeys: this.keys.length,
            healthyKeys: healthy,
            coolingDownKeys: this.keys.length - healthy,
            activeIndex: this.currentIndex
        }
    }

    private classifyError(error: any): GeminiErrorType {
        const msg = error?.message?.toLowerCase() || ''
        const status = error?.status || error?.response?.status

        if (status === 401 || status === 403 || msg.includes('api_key_invalid') || msg.includes('permission denied')) {
            return 'AUTH_ERROR'
        }
        if (status === 429 || msg.includes('too many requests') || msg.includes('quota')) {
            if (msg.includes('quota')) return 'QUOTA_ERROR'
            return 'RATE_LIMIT'
        }
        if (status >= 500 && status < 600) {
            return 'TEMPORARY_SERVER_ERROR'
        }
        if (status === 400 || msg.includes('invalid argument') || msg.includes('bad request')) {
            return 'INVALID_REQUEST'
        }
        if (status === 404 || msg.includes('models/')) {
            return 'MODEL_NOT_FOUND'
        }
        if (msg.includes('safety') || msg.includes('blocked')) {
            return 'SAFETY_BLOCK'
        }
        if (msg.includes('fetch') || msg.includes('network') || msg.includes('timeout') || msg.includes('econnrefused')) {
            return 'NETWORK_ERROR'
        }
        
        return 'UNKNOWN'
    }

    private applyCooldown(state: GeminiKeyState, errorType: GeminiErrorType) {
        state.consecutiveFailures++
        state.lastFailureAt = Date.now()
        state.lastFailureType = errorType

        let baseDelay = 0
        switch (errorType) {
            case 'AUTH_ERROR': baseDelay = 5 * 60 * 1000; break // 5 min
            case 'RATE_LIMIT':
            case 'QUOTA_ERROR': baseDelay = 30 * 1000; break // 30 sec
            case 'NETWORK_ERROR': baseDelay = 15 * 1000; break // 15 sec
            case 'TEMPORARY_SERVER_ERROR': baseDelay = 10 * 1000; break // 10 sec
            default: return // No cooldown for INVALID_REQUEST, SAFETY_BLOCK etc
        }

        // Exponential backoff capped at 5 minutes
        const multiplier = Math.pow(2, Math.min(state.consecutiveFailures - 1, 4))
        const delay = Math.min(baseDelay * multiplier, 5 * 60 * 1000)

        state.cooldownUntil = Date.now() + delay
        console.warn(`[GEMINI] Key slot ${state.index} applying cooldown: ${delay}ms for ${errorType}`)
    }

    private getHealthyKey(): GeminiKeyState | null {
        const now = Date.now()
        let checked = 0

        while (checked < this.keys.length) {
            const state = this.keys[this.currentIndex]
            
            if (!state.cooldownUntil || state.cooldownUntil < now) {
                // Key is healthy
                if (state.cooldownUntil) {
                    state.cooldownUntil = undefined
                    state.consecutiveFailures = 0 // Restored
                }
                return state
            }

            // Skip cooling down key
            this.currentIndex = (this.currentIndex + 1) % this.keys.length
            checked++
        }

        return null // All keys are cooling down
    }

    private sleep(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms))
    }

    /**
     * Centralized execution wrapper with failover and bounded retries.
     */
    public async executeWithGeminiFailover<T>(operation: (genAI: GoogleGenerativeAI) => Promise<T>): Promise<T> {
        let attempts = 0
        const maxAttempts = Math.min(this.keys.length, 4)
        const startTime = Date.now()
        const MAX_TOTAL_BUDGET_MS = 18_000 // Total time budget across all failover attempts
        let lastError: any = null

        while (attempts < maxAttempts) {
            if (Date.now() - startTime >= MAX_TOTAL_BUDGET_MS) {
                console.warn(`[GEMINI] Overall time budget exceeded (${MAX_TOTAL_BUDGET_MS}ms). Aborting retries.`)
                break
            }

            const state = this.getHealthyKey()
            
            if (!state) {
                // All keys are cooling down. This usually means project-wide quota or total outage.
                console.error(`[GEMINI] All keys unavailable. AI_QUOTA_EXHAUSTED`)
                throw new Error('AI_QUOTA_EXHAUSTED')
            }

            console.log(`[GEMINI] Request started. keySlot=${state.index} attempt=${attempts + 1}/${maxAttempts}`)
            const ai = new GoogleGenerativeAI(state.key)
            state.lastUsedAt = Date.now()

            try {
                const result = await operation(ai)
                // Success: mark healthy and reset consecutive failures
                state.consecutiveFailures = 0
                state.cooldownUntil = undefined
                console.log(`[GEMINI] Request succeeded on keySlot=${state.index} in ${Date.now() - startTime}ms`)
                return result
            } catch (err: any) {
                attempts++
                const errType = this.classifyError(err)
                lastError = err

                console.warn(`[GEMINI] Request failed. keySlot=${state.index} errorType=${errType} status=${err?.status || err?.response?.status || 'unknown'} elapsed=${Date.now() - startTime}ms`)

                // Deterministic non-retryable errors
                if (errType === 'INVALID_REQUEST' || errType === 'SAFETY_BLOCK' || errType === 'MODEL_NOT_FOUND') {
                    throw err
                }

                // Apply per-key cooldown
                this.applyCooldown(state, errType)

                // Check remaining time budget before sleeping
                const remainingBudget = MAX_TOTAL_BUDGET_MS - (Date.now() - startTime)
                if (remainingBudget <= 500) {
                    break
                }

                // Project-wide rate limits (429) shouldn't cause us to just jump to the next key 
                // instantly, because it shares the same quota. We should back off globally.
                if (errType === 'RATE_LIMIT' || errType === 'QUOTA_ERROR') {
                    if (attempts < maxAttempts) {
                        const backoff = Math.min(1000 * Math.pow(2, attempts - 1), remainingBudget - 500)
                        if (backoff > 0) {
                            console.warn(`[GEMINI] Project quota exhausted. Backing off ${backoff}ms before retry...`)
                            await this.sleep(backoff)
                        }
                    }
                } else if (errType === 'AUTH_ERROR') {
                    // Auth error is key-specific. Advance index immediately so we use a different key.
                    this.currentIndex = (this.currentIndex + 1) % this.keys.length
                } else {
                    // Temporary server error / network error
                    if (attempts < maxAttempts) {
                        const sleepMs = Math.min(500, remainingBudget - 500)
                        if (sleepMs > 0) await this.sleep(sleepMs)
                        this.currentIndex = (this.currentIndex + 1) % this.keys.length
                    }
                }
            }
        }

        console.error(`[GEMINI] Request failed after ${attempts} attempts (${Date.now() - startTime}ms). AI_SERVICE_UNAVAILABLE`)
        throw (lastError || new Error('AI_SERVICE_UNAVAILABLE'))
    }
}

// Singleton instance
export const keyManager = new GeminiKeyManager()
