import apiClient from './apiClient'
import type { ChatMessage, ChatSession, AIResponse, LocationContext } from '@/types'

export interface SendMessageParams {
    message: string
    language: string
    sessionId?: string
    activeMuseumId?: string
    location?: LocationContext
    tripContext?: Record<string, unknown>
}

export const chatService = {
    async sendMessage(params: SendMessageParams): Promise<{
        session: ChatSession
        message: ChatMessage
        aiResponse: AIResponse
    }> {
        const res = await apiClient.post('/chat/message', params, {
            timeout: 45000,
        })
        return res.data
    },

    async getSessions(): Promise<ChatSession[]> {
        const res = await apiClient.get('/chat/sessions')
        return res.data.sessions as ChatSession[]
    },

    async getSession(sessionId: string): Promise<ChatSession> {
        const res = await apiClient.get(`/chat/sessions/${sessionId}`)
        return res.data.session as ChatSession
    },

    async createSession(language: string): Promise<ChatSession> {
        const res = await apiClient.post('/chat/sessions', { language })
        return res.data.session as ChatSession
    },
}
