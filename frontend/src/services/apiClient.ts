import axios from 'axios'
import type { APIError } from '@/types'

const BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api'

export const apiClient = axios.create({
    baseURL: BASE_URL,
    timeout: 30000,
    headers: {
        'Content-Type': 'application/json',
    },
})

// Add auth token to requests
apiClient.interceptors.request.use((config) => {
    const session = localStorage.getItem('muse_auth')
    if (session) {
        try {
            const parsed = JSON.parse(session)
            const token = parsed?.access_token
            if (token) {
                config.headers.Authorization = `Bearer ${token}`
            }
        } catch {
            // ignore
        }
    }
    return config
})

// Normalize errors
apiClient.interceptors.response.use(
    (response) => response,
    (error) => {
        if (axios.isAxiosError(error)) {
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
