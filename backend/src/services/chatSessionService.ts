import { v4 as uuidv4 } from 'uuid'
import supabase from '../config/supabase'

export interface ChatSessionRow {
    id: string
    user_id?: string
    language: string
    title?: string
    active_museum_id?: string
    created_at: string
    updated_at?: string
}

export interface ChatMessageRow {
    id: string
    session_id: string
    role: 'user' | 'assistant'
    content: string
    language: string
    ai_response_json?: string
    created_at: string
}

export async function createSession(
    language: string,
    userId?: string,
    activeMuseumId?: string
): Promise<ChatSessionRow> {
    const id = uuidv4()
    
    // Attempt full insert with active_museum_id (requires migration 001)
    const { data, error } = await supabase
        .from('chat_sessions')
        .insert({
            id,
            user_id: userId ?? null,
            language,
            active_museum_id: activeMuseumId ?? null,
        })
        .select()
        .single()

    if (error) {
        // If the column doesn't exist yet (migration 001 not applied), retry without it
        if (error.message?.includes('active_museum_id') || error.code === '42703') {
            console.warn('[MUSE ChatSession] active_museum_id column missing — run migration 001. Retrying without it.')
            const { data: data2, error: error2 } = await supabase
                .from('chat_sessions')
                .insert({
                    id,
                    user_id: userId ?? null,
                    language,
                })
                .select()
                .single()
            if (error2) throw new Error(`Failed to create session: ${error2.message}`)
            return data2 as ChatSessionRow
        }
        throw new Error(`Failed to create session: ${error.message}`)
    }

    return data as ChatSessionRow
}

export async function getSession(sessionId: string): Promise<ChatSessionRow | null> {
    const { data } = await supabase
        .from('chat_sessions')
        .select('*')
        .eq('id', sessionId)
        .single()
    return data as ChatSessionRow | null
}

/**
 * Returns sessions owned by the given user, sorted by most recently active.
 * Returns empty array for unauthenticated callers (userId undefined).
 */
export async function getUserSessions(userId?: string, limit = 20): Promise<ChatSessionRow[]> {
    if (!userId) return []

    const { data, error } = await supabase
        .from('chat_sessions')
        .select('*')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false })
        .limit(limit)

    if (error) {
        // Log the exact Supabase error for debugging — safe, no keys or tokens logged
        console.error(
            '[CHAT SESSIONS ERROR] Supabase query failed:',
            '\n  message:', error.message,
            '\n  code:', error.code,
            '\n  details:', error.details,
            '\n  hint:', error.hint
        )
        // Return empty list rather than crashing — sessions are a non-critical enhancement
        return []
    }

    return (data ?? []) as ChatSessionRow[]
}

/**
 * Returns messages for a session sorted oldest → newest (chronological order).
 */
export async function getSessionMessages(sessionId: string, limit = 50): Promise<ChatMessageRow[]> {
    const { data } = await supabase
        .from('chat_messages')
        .select('*')
        .eq('session_id', sessionId)
        .order('created_at', { ascending: true })
        .limit(limit)
    return (data ?? []) as ChatMessageRow[]
}

export async function addUserMessage(
    sessionId: string,
    content: string,
    language: string
): Promise<ChatMessageRow> {
    const id = uuidv4()
    const { data, error } = await supabase
        .from('chat_messages')
        .insert({ id, session_id: sessionId, role: 'user', content, language })
        .select()
        .single()

    if (error) throw new Error(`Failed to save message: ${error.message}`)
    return data as ChatMessageRow
}

export async function addAssistantMessage(
    sessionId: string,
    content: string,
    language: string,
    aiResponseJson?: string
): Promise<ChatMessageRow> {
    const id = uuidv4()
    const { data, error } = await supabase
        .from('chat_messages')
        .insert({
            id,
            session_id: sessionId,
            role: 'assistant',
            content,
            language,
            ai_response_json: aiResponseJson,
        })
        .select()
        .single()

    if (error) throw new Error(`Failed to save assistant message: ${error.message}`)

    // Update session updated_at so the history sidebar sorts correctly
    await supabase
        .from('chat_sessions')
        .update({ updated_at: new Date().toISOString() })
        .eq('id', sessionId)

    return data as ChatMessageRow
}

export async function updateSessionTitle(sessionId: string, title: string): Promise<void> {
    await supabase.from('chat_sessions').update({ title }).eq('id', sessionId)
}

/**
 * Persists the active museum ID for this session so it can be restored when
 * the user reopens the conversation later. Uses upsert on updated_at to avoid
 * a separate round-trip.
 */
export async function updateSessionMuseum(sessionId: string, museumId: string): Promise<void> {
    const { error } = await supabase
        .from('chat_sessions')
        .update({ active_museum_id: museumId, updated_at: new Date().toISOString() })
        .eq('id', sessionId)

    if (error) {
        // Column may not exist yet if migration 001 hasn't been applied — fall back to timestamp-only update
        if (error.message?.includes('active_museum_id') || error.code === '42703') {
            console.warn('[MUSE ChatSession] active_museum_id column missing — run migration 001. Updating updated_at only.')
            await supabase
                .from('chat_sessions')
                .update({ updated_at: new Date().toISOString() })
                .eq('id', sessionId)
        }
        // Other errors are non-fatal — this is best-effort context persistence
    }
}
