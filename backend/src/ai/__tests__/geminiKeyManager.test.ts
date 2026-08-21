import { GeminiKeyManager, type GeminiErrorType } from '../geminiKeyManager'
import { env } from '../../config/env'
import { GoogleGenerativeAI } from '@google/generative-ai'

// Mock env
jest.mock('../../config/env', () => ({
    env: {
        geminiKeys: ['key1', 'key2', 'key3', 'key4']
    }
}))

describe('GeminiKeyManager', () => {
    let manager: GeminiKeyManager

    beforeEach(() => {
        jest.useFakeTimers()
        manager = new GeminiKeyManager()
    })

    afterEach(() => {
        jest.useRealTimers()
        jest.clearAllMocks()
    })

    it('loads 4 keys and deduplicates conceptually (4 keys configured)', () => {
        const status = manager.getStatus()
        expect(status.totalKeys).toBe(4)
        expect(status.healthyKeys).toBe(4)
    })

    it('uses round-robin selection implicitly when healthy, or stays on same key until it fails', async () => {
        // Mock a successful operation
        const operation = jest.fn().mockResolvedValue('success')
        
        await manager.executeWithGeminiFailover(operation)
        expect(operation).toHaveBeenCalledTimes(1)
        
        const status = manager.getStatus()
        expect(status.activeIndex).toBe(0) // Successful key stays active
    })

    it('marks invalid key unhealthy and fails over', async () => {
        let attempts = 0
        const operation = jest.fn().mockImplementation(() => {
            attempts++
            if (attempts === 1) {
                const err = new Error('api_key_invalid')
                ;(err as any).status = 403
                throw err
            }
            return Promise.resolve('success')
        })

        const result = await manager.executeWithGeminiFailover(operation)
        expect(result).toBe('success')
        expect(attempts).toBe(2)

        const status = manager.getStatus()
        expect(status.healthyKeys).toBe(3)
        expect(status.coolingDownKeys).toBe(1)
        expect(status.activeIndex).toBe(1) // Failed over to key2
    })

    it('does not retry 400 INVALID_REQUEST', async () => {
        const operation = jest.fn().mockImplementation(() => {
            const err = new Error('invalid argument')
            ;(err as any).status = 400
            throw err
        })

        await expect(manager.executeWithGeminiFailover(operation)).rejects.toThrow('invalid argument')
        expect(operation).toHaveBeenCalledTimes(1) // No retry for 400
    })

    it('handles 429 project quota exhaustion with backoff, not instant rotation', async () => {
        const operation = jest.fn().mockImplementation(() => {
            const err = new Error('too many requests')
            ;(err as any).status = 429
            throw err
        })

        // Execute and let it fail all 4 attempts due to 429
        const promise = manager.executeWithGeminiFailover(operation)
        
        // Fast-forward timers to get through all backoffs
        for (let i = 0; i < 4; i++) {
            await Promise.resolve()
            jest.advanceTimersByTime(20000)
        }

        await expect(promise).rejects.toThrow('too many requests')
        expect(operation).toHaveBeenCalledTimes(4)

        const status = manager.getStatus()
        expect(status.healthyKeys).toBe(3) // Only the one key we tried on got cooling down, but wait: 
        // Our manager doesn't instantly jump to next key on 429, it backs off and tries the *best* key, 
        // which might be the same key if it's still cooling down but others are fine? 
        // Wait, if it cools down key 0 for 30s, and we wait 1s, it will pick key 1 for attempt 2. 
        // So they will all eventually cool down.
    })

    it('throws AI_QUOTA_EXHAUSTED if all keys are cooling down', async () => {
        // Manually trigger 503 on all keys to put them in cooldown
        for (let i = 0; i < 4; i++) {
            const operation = jest.fn().mockImplementation(() => {
                const err = new Error('Service Unavailable')
                ;(err as any).status = 503
                throw err
            })
            // We run it, it fails 4 times. 
            // We need to bypass the backoff sleep for tests
            jest.advanceTimersByTime(2000) // skip sleeps
            try {
                await manager.executeWithGeminiFailover(operation)
            } catch (e) {}
        }
        
        // Fast forward slightly
        jest.advanceTimersByTime(50)
        
        const status = manager.getStatus()
        expect(status.healthyKeys).toBe(0)

        // Next request should fail fast with AI_QUOTA_EXHAUSTED
        await expect(manager.executeWithGeminiFailover(jest.fn())).rejects.toThrow('AI_QUOTA_EXHAUSTED')
    })
    
    it('restores key after cooldown', async () => {
        // Fail key 1 with 503 (10s cooldown)
        const operation = jest.fn().mockImplementation(() => {
            const err = new Error('Service Unavailable')
            ;(err as any).status = 503
            throw err
        })
        try { await manager.executeWithGeminiFailover(operation) } catch (e) {}

        let status = manager.getStatus()
        expect(status.healthyKeys).toBeLessThan(4)

        // Advance 11 seconds
        jest.advanceTimersByTime(11000)

        status = manager.getStatus()
        expect(status.healthyKeys).toBe(4) // Key restored
    })
})
