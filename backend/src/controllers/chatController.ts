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
    updateSessionMuseum,
} from '../services/chatSessionService'
import { ApiError } from '../middleware/errorHandler'
import { overpassMuseumProvider } from '../providers/overpassMuseumProvider'
import { getRuntimeDateContext } from '../utils/dateResolver'
import type { Museum } from '../utils/normalizeMuseum'
import { SUPPORTED_LANGUAGE_CODES } from '../utils/languages'
import supabase from '../config/supabase'

// ─── Request validation schemas ──────────────────────────

// Location shape sent by the frontend LocationContext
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
    language: z.enum(SUPPORTED_LANGUAGE_CODES).optional().default('en'),
    sessionId: z.string().uuid().optional(),
    activeMuseumId: z.string().optional(),
    location: locationSchema.optional(),
    destinationLocation: locationSchema.optional(),
    tripContext: z.record(z.string(), z.unknown()).optional(),
})

export { sendMessageSchema }

// ─── Helpers ─────────────────────────────────────────────

/**
 * Generates a deterministic session title from the first user message.
 * If an active museum is present, prefixes it for context.
 * Max 60 characters.
 */
function generateTitle(message: string, activeMuseumName?: string): string {
    const raw = activeMuseumName ? `${activeMuseumName}: ${message}` : message
    if (raw.length <= 60) return raw
    return raw.slice(0, 57) + '...'
}

// ─── Controllers ─────────────────────────────────────────

export async function sendMessage(req: Request, res: Response, next: NextFunction) {
    const reqId = `req_${Math.random().toString(36).substring(2, 7)}`
    const t0 = Date.now()
    try {
        const {
            message,
            language,
            sessionId: existingSessionId,
            activeMuseumId,
            location,
            destinationLocation,
            tripContext,
        } = sendMessageSchema.parse(req.body)

        console.log(`[CHAT ${reqId}] Request start: len=${message.length} lang=${language} hasActiveMuseum=${Boolean(activeMuseumId)}`)
        console.log(`[CHAT START] reqId=${reqId} sessionId=${existingSessionId ?? 'new'} lang=${language} museum=${activeMuseumId ?? 'none'}`)

        // Identity comes from optionalAuth middleware — never trust frontend
        const userId = req.user?.id

        // ── Get or create session ──────────────────────────
        let sessionId = existingSessionId
        let currentSession = null

        if (sessionId) {
            currentSession = await getSession(sessionId)
            if (!currentSession) throw new ApiError('SESSION_NOT_FOUND', 'Chat session not found', 404)

            // If session has a user_id, enforce ownership
            if (currentSession.user_id && userId && currentSession.user_id !== userId) {
                throw new ApiError('FORBIDDEN', 'Access denied', 403)
            }
        } else {
            // Create new session, associating it with the authenticated user if present
            currentSession = await createSession(language, userId, activeMuseumId)
            sessionId = currentSession.id
        }

        // ── Resolve Active Museum Context (Bounded timeout: 3.5s max) ──
        // Priority: (1) frontend-provided activeMuseumId, (2) session's persisted museum
        let activeMuseum: Museum | null = null
        const targetMuseumId = activeMuseumId || currentSession?.active_museum_id

        console.log(`[CHAT ${reqId}] Session ready +${Date.now() - t0}ms`)
        console.log(`[CHAT SESSION] reqId=${reqId} sessionId=${sessionId ?? 'unknown'} userIdPresent=${Boolean(userId)} activeMuseumId=${targetMuseumId ?? 'none'}`)

        const tResolveStart = Date.now()
        if (targetMuseumId) {
            // Priority 1: Synchronous memory cache
            if (overpassMuseumProvider.getCachedDetail) {
                activeMuseum = overpassMuseumProvider.getCachedDetail(targetMuseumId) || null
            }

            // Priority 2: Fast lookup (skips full enrichment) bounded to 3000ms
            if (!activeMuseum) {
                try {
                    activeMuseum = await Promise.race([
                        overpassMuseumProvider.getDetails(targetMuseumId, true), // true = skipEnrichment
                        new Promise<null>((_, reject) =>
                            setTimeout(() => reject(new Error('Active museum resolution timed out')), 3000)
                        )
                    ])
                } catch (err) {
                    console.warn(`[CHAT ${reqId}] Active museum resolution skipped (+${Date.now() - tResolveStart}ms):`, (err as Error).message)
                }
            }
            
            if (activeMuseum) {
                console.log(`[CHAT ${reqId}] Active museum resolved: "${activeMuseum.name}" +${Date.now() - tResolveStart}ms`)
            }
        }

        // Persist museum context change to session (for restore on reload)
        const newActiveId = activeMuseum?.id || activeMuseumId
        if (sessionId && newActiveId && newActiveId !== currentSession?.active_museum_id) {
            await updateSessionMuseum(sessionId, newActiveId)
        }

        // ── Load conversation history (last 30 messages) ───
        const messages = await getSessionMessages(sessionId, 30)
        const history = messages.map(m => ({ role: m.role, content: m.content }))

        // ── Persist user message ───────────────────────────
        const userMsg = await addUserMessage(sessionId, message, language)

        console.log(`[CHAT ${reqId}] History & user msg persisted (${messages.length} msgs) +${Date.now() - t0}ms`)
        console.log(`[CHAT USER MESSAGE SAVED] reqId=${reqId} sessionId=${sessionId} messageLength=${message.length}`)

        // ── Auto-generate session title from first message ──
        if (messages.length === 0) {
            const title = generateTitle(message, activeMuseum?.name)
            await updateSessionTitle(sessionId, title)
        }

        // ── Compute Runtime Date Context (server clock truth) ──
        const runtimeDateContext = getRuntimeDateContext()

        // ── Run AI agent ───────────────────────────────────
        console.log(`[CHAT ${reqId}] AI agent running +${Date.now() - t0}ms`)
        console.log(`[GEMINI START] reqId=${reqId} sessionId=${sessionId} messageLength=${message.length}`)
        let agentOutput
        try {
            agentOutput = await runMuseAgent({
                message,
                language,
                history,
                context: {
                    userId,
                    sessionId,
                    currentLat: location?.lat,
                    currentLng: location?.lng,
                    activeMuseum,
                    runtimeDateContext,
                },
            })
            console.log(`[CHAT ${reqId}] AI agent completed +${Date.now() - t0}ms`)
            console.log(`[GEMINI SUCCESS] reqId=${reqId} sessionId=${sessionId} durationMs=${Date.now() - t0}`)
        } catch (err) {
            // AI failure — user message is already saved; save a graceful error response
            const error = err as Error & { status?: number; code?: string }
            console.warn(`[CHAT ERROR] stage=ai_agent errorName=${error?.name ?? 'Error'} errorMessage=${error?.message ?? 'unknown'} status=${error?.status ?? 'unknown'} code=${error?.code ?? 'unknown'} durationMs=${Date.now() - t0}`)
            console.warn(`[CHAT ${reqId}] AI agent fallback triggered (+${Date.now() - t0}ms):`, (err as Error).message)
            const errorMsg = 'I encountered an issue processing your request. Please try again.'
            const errJson = JSON.stringify({ message: errorMsg, language, intent: 'error' })
            const assistantErrMsg = await addAssistantMessage(sessionId, errorMsg, language, errJson)
            return res.json({
                session: { id: sessionId, language, messages: [], createdAt: new Date().toISOString() },
                message: { id: userMsg.id, sessionId, role: 'user', content: message, language, createdAt: userMsg.created_at },
                aiResponse: { message: errorMsg, language, intent: 'error', museums: [], itinerary: null, booking: null, suggestedActions: [], toolCalls: [] },
                assistantMessageId: assistantErrMsg.id,
            })
        }

        // ── Persist assistant response ─────────────────────
        const assistantMsg = await addAssistantMessage(
            sessionId,
            agentOutput.message,
            agentOutput.language,
            JSON.stringify(agentOutput)
        )

        console.log(`[CHAT ${reqId}] Assistant response saved +${Date.now() - t0}ms`)
        console.log(`[ASSISTANT MESSAGE SAVED] reqId=${reqId} sessionId=${sessionId} messageLength=${agentOutput.message.length}`)

        // ── Build structured AI response ───────────────────
        const aiResponse = {
            message: agentOutput.message,
            language: agentOutput.language,
            intent: agentOutput.intent,
            museums: agentOutput.museums ?? [],
            itinerary: agentOutput.itinerary ?? null,
            tripExtras: (agentOutput as any).tripExtras ?? null,
            booking: agentOutput.booking ?? null,
            activeMuseum: activeMuseum ?? null,
            suggestedActions: buildSuggestedActions(agentOutput, activeMuseum),
            toolCalls: (agentOutput.toolCalls ?? []).map(tc => ({
                id: tc.name,
                name: tc.name,
                status: tc.status,
            })),
        }

        console.log(`[CHAT ${reqId}] Request complete +${Date.now() - t0}ms`)
        console.log(`[CHAT COMPLETE] reqId=${reqId} sessionId=${sessionId} durationMs=${Date.now() - t0}`)

        res.json({
            session: {
                id: sessionId,
                language,
                messages: [],
                createdAt: currentSession?.created_at ?? new Date().toISOString(),
                activeMuseumId: targetMuseumId ?? null,
            },
            message: {
                id: userMsg.id,
                sessionId,
                role: 'user',
                content: message,
                language,
                createdAt: userMsg.created_at,
            },
            aiResponse,
            assistantMessageId: assistantMsg.id,
        })
    } catch (err) {
        const error = err as Error & { status?: number; code?: string }
        console.error(`[CHAT ERROR] stage=request_total errorName=${error?.name ?? 'Error'} errorMessage=${error?.message ?? 'unknown'} status=${error?.status ?? 'unknown'} code=${error?.code ?? 'unknown'} durationMs=${Date.now() - t0}`)
        console.error(`[CHAT ${reqId}] Request failed with exception (+${Date.now() - t0}ms):`, err)
        next(err)
    }
}

function buildSuggestedActions(output: { museums?: unknown[]; itinerary?: unknown; tripExtras?: unknown }, activeMuseum?: Museum | null) {
    const actions = []
    if (activeMuseum) {
        actions.push({ label: 'Book Tickets', action: 'book_tickets', params: { museumId: activeMuseum.id } })
    }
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
        const { language } = z.object({
            language: z.enum(SUPPORTED_LANGUAGE_CODES).default('en'),
        }).parse(req.body)

        const userId = req.user?.id
        const session = await createSession(language, userId)

        res.status(201).json({
            session: {
                id: session.id,
                userId: session.user_id,
                language: session.language,
                title: session.title ?? 'New conversation',
                activeMuseumId: session.active_museum_id ?? null,
                messages: [],
                createdAt: session.created_at,
                updatedAt: session.updated_at ?? null,
            },
        })
    } catch (err) {
        next(err)
    }
}

export async function getChatSessions(req: Request, res: Response, next: NextFunction) {
    try {
        const userId = req.user?.id
        // Unauthenticated callers get an empty list — do not expose other users' sessions
        const sessions = await getUserSessions(userId)

        res.json({
            sessions: sessions.map(s => ({
                id: s.id,
                userId: s.user_id,
                language: s.language,
                title: s.title ?? 'New conversation',
                activeMuseumId: s.active_museum_id ?? null,
                messages: [],
                createdAt: s.created_at,
                updatedAt: s.updated_at ?? null,
            })),
        })
    } catch (err) {
        next(err)
    }
}

export async function getChatSession(req: Request, res: Response, next: NextFunction) {
    try {
        const sessionId = req.params['sessionId'] as string
        const session = await getSession(sessionId)

        // Return 404 for missing AND for sessions belonging to other users
        // (don't leak existence via different error codes)
        if (!session) {
            throw new ApiError('SESSION_NOT_FOUND', 'Chat session not found', 404)
        }
        if (session.user_id && req.user?.id && session.user_id !== req.user.id) {
            throw new ApiError('SESSION_NOT_FOUND', 'Chat session not found', 404)
        }

        const rawMessages = await getSessionMessages(sessionId)

        const parsedMessages = rawMessages.map(m => {
            let aiResponse = undefined
            if (m.ai_response_json) {
                try {
                    aiResponse = JSON.parse(m.ai_response_json)
                } catch {
                    aiResponse = undefined
                }
            }
            return {
                id: m.id,
                sessionId: m.session_id,
                role: m.role,
                content: m.content,
                language: m.language,
                aiResponse,
                createdAt: m.created_at,
            }
        })

        // Collect booking IDs that exist in the conversation to reconcile live status from DB
        const bookingIds = parsedMessages
            .map(m => m.aiResponse?.booking?.bookingId)
            .filter((id): id is string => Boolean(id))

        if (bookingIds.length > 0) {
            try {
                const { data: dbBookings } = await supabase
                    .from('bookings')
                    .select('*')
                    .in('id', bookingIds)

                if (dbBookings && dbBookings.length > 0) {
                    const bookingMap = new Map(dbBookings.map(b => [b.id, b]))
                    for (const msg of parsedMessages) {
                        const bId = msg.aiResponse?.booking?.bookingId
                        if (bId && bookingMap.has(bId)) {
                            const dbb = bookingMap.get(bId)!
                            // Reconcile status and key metadata from authoritative DB row
                            msg.aiResponse.booking.status = dbb.status
                            msg.aiResponse.booking.bookingReference = dbb.booking_reference
                            msg.aiResponse.booking.totalAmount = Number(dbb.amount)
                            msg.aiResponse.booking.currency = dbb.currency
                            msg.aiResponse.booking.date = dbb.visit_date
                            msg.aiResponse.booking.time = dbb.visit_time
                            msg.aiResponse.booking.ticketCount = dbb.visitor_count
                            msg.aiResponse.booking.ticketType = dbb.ticket_type
                        }
                    }
                }
            } catch (err) {
                console.warn('[MUSE Chat] Failed to reconcile bookings for session:', sessionId, (err as Error).message)
            }
        }

        res.json({
            session: {
                id: session.id,
                userId: session.user_id,
                language: session.language,
                title: session.title ?? 'New conversation',
                activeMuseumId: session.active_museum_id ?? null,
                messages: parsedMessages,
                createdAt: session.created_at,
                updatedAt: session.updated_at ?? null,
            },
        })
    } catch (err) {
        next(err)
    }
}
