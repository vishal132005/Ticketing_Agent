import axios from 'axios'
import type { APIError } from '@/types'
import { supabase } from '@/lib/supabase'

const BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api'

export const apiClient = axios.create({
    baseURL: BASE_URL,
    timeout: 30000,
    headers: {
        'Content-Type': 'application/json',
    },
})

// ─── Request interceptor — inject Supabase access token ──
// Uses supabase.auth.getSession() rather than raw localStorage parsing
// so the token is always fresh and comes from the verified Supabase client.
apiClient.interceptors.request.use(async (config) => {
    try {
        const { data: { session } } = await supabase.auth.getSession()
        if (session?.access_token) {
            config.headers.Authorization = `Bearer ${session.access_token}`
        }
    } catch {
        // If session retrieval fails, proceed without auth header
    }
    return config
})

// ─── Response interceptor — normalize errors ─────────────
apiClient.interceptors.response.use(
    (response) => response,
    (error) => {
        if (axios.isAxiosError(error)) {
            // Handle expired/invalid session — clear local state gracefully
            if (error.response?.status === 401) {
                // Don't sign out here to avoid import cycle; the UI should
                // handle 401 by prompting re-authentication via AuthContext
                console.warn('[MUSE] API returned 401 — session may have expired')
            }
            const apiError: APIError = error.response?.data?.error || {
                code: 'NETWORK_ERROR',
                message: error.message || 'Network error occurred',
            }
            return Promise.reject(apiError)
        }
        return Promise.reject({ code: 'UNKNOWN_ERROR', message: 'An unknown error occurred' })
    }
)

export default apiClient
