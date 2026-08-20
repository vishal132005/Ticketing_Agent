import {
    type Content,
    type FunctionCall,
    type Part,
} from '@google/generative-ai'
import { createMuseumAgent, buildGeminiHistory, GEMINI_MODELS } from './geminiClient'
import { executeTool, ToolContext } from './toolExecutor'

export interface AgentInput {
    message: string
    language: string
    history: Array<{ role: string; content: string }>
    context: ToolContext
}

export interface AgentOutput {
    message: string
    language: string
    intent?: string
    museums?: unknown[]
    itinerary?: unknown
    booking?: unknown
    tripExtras?: unknown
    toolCalls?: Array<{ name: string; status: string; result?: unknown }>
}

const MAX_TOOL_ROUNDS = 5 // Prevent infinite loops

export async function runMuseAgent(input: AgentInput): Promise<AgentOutput> {
    // Try each model in the fallback list
    let lastError: Error | null = null
    for (let modelIdx = 0; modelIdx < GEMINI_MODELS.length; modelIdx++) {
        try {
            return await runWithModel(input, modelIdx)
        } catch (err) {
            const e = err as Error & { status?: number }
            const msg = e.message ?? ''
            // Retry on model-level 503 or 404 (deprecated model)
            const isRetryable = msg.includes('503') || msg.includes('503 Service Unavailable') ||
                msg.includes('404') || msg.includes('no longer available') || msg.includes('not found')
            if (isRetryable && modelIdx < GEMINI_MODELS.length - 1) {
                console.warn(`[MUSE Agent] Model ${GEMINI_MODELS[modelIdx]} unavailable, trying fallback...`)
                lastError = e
                continue
            }
            throw err
        }
    }
    // All models failed — return graceful degradation
    console.error('[MUSE Agent] All models failed:', lastError?.message)
    return {
        message: "I'm experiencing some technical difficulties right now. Please try again in a moment.",
        language: input.language,
    }
}

async function runWithModel(input: AgentInput, modelIdx: number): Promise<AgentOutput> {
    const model = createMuseumAgent(modelIdx)
    const history: Content[] = buildGeminiHistory(input.history)

    const chat = model.startChat({ history })

    let userMessage = input.message
    // Append language hint if non-English so Gemini knows what to respond in
    if (input.language !== 'en') {
        const langNames: Record<string, string> = {
            hi: 'Hindi',
            mr: 'Marathi',
            fr: 'French',
        }
        userMessage += ` [Respond in ${langNames[input.language] ?? input.language}]`
    }

    let response = await chat.sendMessage(userMessage)
    const toolCallLog: Array<{ name: string; status: string; result?: unknown }> = []

    // ─── Tool calling loop ─────────────────────────────
    let rounds = 0
    while (rounds < MAX_TOOL_ROUNDS) {
        const candidate = response.response.candidates?.[0]
        if (!candidate) break

        // Find function calls in the response
        const functionCalls = candidate.content.parts
            .filter((p: Part): p is Part & { functionCall: FunctionCall } => 'functionCall' in p && !!(p as Part & { functionCall?: FunctionCall }).functionCall)
            .map((p: Part & { functionCall: FunctionCall }) => p.functionCall)

        if (functionCalls.length === 0) break

        rounds++

        // Execute all tool calls in parallel
        const toolResults = await Promise.all(
            functionCalls.map(async (fc) => {
                try {
                    const result = await executeTool(fc.name, fc.args as Record<string, unknown>, input.context)
                    toolCallLog.push({ name: fc.name, status: 'done', result })
                    return {
                        functionResponse: {
                            name: fc.name,
                            response: { result },
                        },
                    }
                } catch (err) {
                    const errorMsg = err instanceof Error ? err.message : 'Tool execution failed'
                    console.error(`[MUSE Tool Error] ${fc.name}:`, err)
                    toolCallLog.push({ name: fc.name, status: 'error' })
                    return {
                        functionResponse: {
                            name: fc.name,
                            response: { error: errorMsg },
                        },
                    }
                }
            })
        )

        // Send tool results back to Gemini
        response = await chat.sendMessage(toolResults)
    }

    // ─── Extract final text response ───────────────────
    const finalText = response.response.text()

    // ─── Extract structured data from tool results ─────
    const museums = extractMuseumsFromTools(toolCallLog)
    const itinerary = extractItineraryFromTools(toolCallLog)
    const booking = extractBookingFromTools(toolCallLog)
    const tripExtras = extractTripExtrasFromTools(toolCallLog)

    return {
        message: finalText,
        language: input.language,
        museums: museums.length > 0 ? museums : undefined,
        itinerary: itinerary ?? undefined,
        booking: booking ?? undefined,
        tripExtras: tripExtras ?? undefined,
        toolCalls: toolCallLog,
    }
}

function extractMuseumsFromTools(toolCalls: Array<{ name: string; result?: unknown }>) {
    const museumTools = ['find_nearby_museums', 'search_museums']
    for (const call of toolCalls) {
        if (museumTools.includes(call.name) && call.result) {
            const result = call.result as { museums?: unknown[] }
            if (result.museums?.length) return result.museums
        }
    }
    return []
}

function extractItineraryFromTools(toolCalls: Array<{ name: string; result?: unknown }>) {
    const call = toolCalls.find(c => c.name === 'create_itinerary')
    return call?.result ?? null
}

function extractBookingFromTools(toolCalls: Array<{ name: string; result?: unknown }>) {
    const call = toolCalls.find(c => c.name === 'create_booking' || c.name === 'confirm_booking_details')
    return call?.result ?? null
}

function extractTripExtrasFromTools(toolCalls: Array<{ name: string; result?: unknown }>) {
    const call = toolCalls.find(c => c.name === 'get_trip_extras')
    return call?.result ?? null
}

