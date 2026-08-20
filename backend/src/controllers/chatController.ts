import { Request, Response, NextFunction } from 'express'
import { z } from 'zod'
import { runMuseAgent } from '../ai/museumAgent'
import {
    createSession,
    getSession,
    getUserSessions,
    getSessionMessages,
    addUserMessage,
    addAssistantMessage,
    updateSessionTitle,
} from '../services/chatSessionService'
import { ApiError } from '../middleware/errorHandler'

// ─── Location shape that the frontend (chatService.ts) sends ─────────────────
// Frontend LocationContext: { type, latitude, longitude, city?, country?, address? }
// We accept both lat/lng shorthand AND latitude/longitude from LocationContext
const locationSchema = z.union([
    // Frontend LocationContext shape (primary)
    z.object({
        latitude: z.number(),
        longitude: z.number(),
        type: z.string().optional(),
        city: z.string().optional(),
        country: z.string().optional(),
        address: z.string().optional(),
    }).transform(l => ({ lat: l.latitude, lng: l.longitude, city: l.city, country: l.country })),
    // Shorthand shape (used by tests / direct API callers)
    z.object({
        lat: z.number(),
        lng: z.number(),
        city: z.string().optional(),
        country: z.string().optional(),
    }),
])

const sendMessageSchema = z.object({
    message: z.string().min(1).max(2000),
    language: z.enum(['en', 'hi', 'mr', 'fr']).optional().default('en'),
    sessionId: z.string().uuid().optional(),
    location: locationSchema.optional(),
    destinationLocation: locationSchema.optional(),
    tripContext: z.record(z.string(), z.unknown()).optional(),
})

export { sendMessageSchema }

// Extract user ID from auth header (Supabase JWT) — optional, chat works without auth
function extractUserId(req: Request): string | undefined {
    const auth = req.headers.authorization
    if (!auth?.startsWith('Bearer ')) return undefined
    try {
        // Simple JWT payload extraction (no verification — Supabase RLS handles that)
        const payload = JSON.parse(Buffer.from(auth.split('.')[1], 'base64').toString())
        return payload.sub as string | undefined
    } catch {
        return undefined
    }
}

export async function sendMessage(req: Request, res: Response, next: NextFunction) {
    try {
        const { message, language, sessionId: existingSessionId, location, destinationLocation } = sendMessageSchema.parse(req.body)
        const userId = extractUserId(req)

        // ── Get or create session ──
        let sessionId = existingSessionId
        if (sessionId) {
            const session = await getSession(sessionId)
            if (!session) throw new ApiError('SESSION_NOT_FOUND', 'Chat session not found', 404)
        } else {
            const session = await createSession(language, userId)
            sessionId = session.id
        }

        // ── Load conversation history ──
        const messages = await getSessionMessages(sessionId!, 30)
        const history = messages.map(m => ({ role: m.role, content: m.content }))

        // ── Save user message ──
        const userMsg = await addUserMessage(sessionId!, message, language)

        // ── Auto-set session title from first message ──
        if (messages.length === 0) {
            const title = message.slice(0, 60) + (message.length > 60 ? '...' : '')
            await updateSessionTitle(sessionId!, title)
        }

        // ── Run AI agent ──
        const agentOutput = await runMuseAgent({
            message,
            language,
            history,
            context: {
                userId,
                sessionId: sessionId!,
                currentLat: location?.lat,
                currentLng: location?.lng,
            },
        })

        // ── Save assistant response ──
        const assistantMsg = await addAssistantMessage(
            sessionId!,
            agentOutput.message,
            agentOutput.language,
            JSON.stringify(agentOutput)
        )

        // ── Build response matching AIResponse frontend type ──
        const aiResponse = {
            message: agentOutput.message,
            language: agentOutput.language,
            intent: agentOutput.intent,
            museums: agentOutput.museums ?? [],
            itinerary: agentOutput.itinerary ?? null,
            tripExtras: agentOutput.tripExtras ?? null,
            suggestedActions: buildSuggestedActions(agentOutput),
            toolCalls: (agentOutput.toolCalls ?? []).map(tc => ({
                id: tc.name,
                name: tc.name,
                status: tc.status,
            })),
        }

        res.json({
            session: {
                id: sessionId,
                language,
                messages: [],
                createdAt: new Date().toISOString(),
            },
            message: {
                id: userMsg.id,
                sessionId: sessionId!,
                role: 'user',
                content: message,
                language,
                createdAt: userMsg.created_at,
            },
            aiResponse,
            assistantMessageId: assistantMsg.id,
        })
    } catch (err) {
        next(err)
    }
}

function buildSuggestedActions(output: { museums?: unknown[]; itinerary?: unknown }) {
    const actions = []
    if (output.museums && (output.museums as unknown[]).length > 0) {
        actions.push({ label: 'Plan a Trip', action: 'navigate', params: { path: '/plan' } })
    }
    if (output.itinerary) {
        actions.push({ label: 'View Itinerary', action: 'show_itinerary', params: {} })
    }
    return actions
}

export async function createChatSession(req: Request, res: Response, next: NextFunction) {
    try {
        const { language } = z.object({ language: z.enum(['en', 'hi', 'mr', 'fr']).default('en') }).parse(req.body)
        const userId = extractUserId(req)
        const session = await createSession(language, userId)
        res.status(201).json({
            session: {
                id: session.id,
                userId: session.user_id,
                language: session.language,
                messages: [],
                createdAt: session.created_at,
            },
        })
    } catch (err) {
        next(err)
    }
}

export async function getChatSessions(req: Request, res: Response, next: NextFunction) {
    try {
        const userId = extractUserId(req)
        const sessions = await getUserSessions(userId)
        res.json({ sessions })
    } catch (err) {
        next(err)
    }
}

export async function getChatSession(req: Request, res: Response, next: NextFunction) {
    try {
        const sessionId = req.params['sessionId'] as string
        const session = await getSession(sessionId)
        if (!session) throw new ApiError('SESSION_NOT_FOUND', 'Chat session not found', 404)

        const messages = await getSessionMessages(sessionId)
        res.json({
            session: {
                id: session.id,
                language: session.language,
                title: session.title,
                messages: messages.map(m => ({
                    id: m.id,
                    sessionId: m.session_id,
                    role: m.role,
                    content: m.content,
                    language: m.language,
                    aiResponse: m.ai_response_json ? JSON.parse(m.ai_response_json) : undefined,
                    createdAt: m.created_at,
                })),
                createdAt: session.created_at,
                updatedAt: session.updated_at,
            },
        })
    } catch (err) {
        next(err)
    }
}
