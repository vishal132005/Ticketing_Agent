import {
    type Content,
    type FunctionCall,
    type Part,
} from '@google/generative-ai'
import { createMuseumAgent, buildGeminiHistory, type AgentRuntimeContext } from './geminiClient'
import { executeTool, ToolContext } from './toolExecutor'
import type { Museum } from '../utils/normalizeMuseum'
import type { RuntimeDateContext } from '../utils/dateResolver'
import { SUPPORTED_LANGUAGES } from '../utils/languages'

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

const MAX_RETRIES = 3

export async function runMuseAgent(input: AgentInput): Promise<AgentOutput> {
    try {
        return await runWithModel(input, 0)
    } catch (err: any) {
        console.error('[MUSE Agent] Request failed (after manager retries):', err?.message)
        
        // Return graceful degradation if all keys/quotas are exhausted
        if (err?.message === 'AI_QUOTA_EXHAUSTED' || err?.message === 'AI_SERVICE_UNAVAILABLE') {
            return {
                message: "MUSE AI is temporarily unavailable. Please try again in a moment.",
                language: input.language,
            }
        }
        
        // Return generic fallback for other unhandled model errors
        return {
            message: "I'm experiencing technical difficulties. Please try your request again.",
            language: input.language,
        }
    }
}

async function runWithModel(input: AgentInput, modelIdx: number): Promise<AgentOutput> {
    const runtimeCtx: AgentRuntimeContext = {
        currentDate: input.context.runtimeDateContext?.currentDate,
        currentDateTime: input.context.runtimeDateContext?.currentDateTime,
        currentTime: input.context.runtimeDateContext?.currentTime,
        timezone: input.context.runtimeDateContext?.timezone,
        locale: input.context.runtimeDateContext?.locale,
        activeMuseum: input.context.activeMuseum,
        languageCode: input.language,
        languageName: SUPPORTED_LANGUAGES.find(l => l.code === input.language)?.englishName || 'English',
    }
    const model = createMuseumAgent(modelIdx, runtimeCtx)
    const history: Content[] = buildGeminiHistory(input.history)

    let userMessage = input.message
    if (input.language !== 'en') {
        const langNames: Record<string, string> = {
            hi: 'Hindi',
            mr: 'Marathi',
            fr: 'French',
        }
        userMessage += ` [Respond in ${langNames[input.language] ?? input.language}]`
    }

    // Build the contents array
    const contents: Content[] = [
        ...history,
        { role: 'user', parts: [{ text: userMessage }] },
    ]

    const toolCallLog: Array<{ name: string; status: string; result?: unknown }> = []
    let rounds = 0
    let lastResponseText = ''

    while (rounds < MAX_TOOL_ROUNDS) {
        rounds++
        const response = await model.generateContent({ contents })
        const candidate = response.response.candidates?.[0]
        if (!candidate) break

        const parts = candidate.content.parts
        // Append model response to conversation history
        contents.push({ role: 'model', parts })

        // Find function calls
        const functionCalls = parts
            .filter((p: Part): p is Part & { functionCall: FunctionCall } => 'functionCall' in p && !!(p as Part & { functionCall?: FunctionCall }).functionCall)
            .map((p: Part & { functionCall: FunctionCall }) => p.functionCall)

        if (functionCalls.length === 0) {
            lastResponseText = response.response.text()
            break
        }

        // Execute all tool calls with bounded timeout (8s max per tool)
        const toolTimeoutMs = 8_000
        const toolResultParts: Part[] = await Promise.all(
            functionCalls.map(async (fc) => {
                const toolStart = Date.now()
                try {
                    console.log(`[TOOL] ${fc.name} start`)
                    const result = await Promise.race([
                        executeTool(fc.name, fc.args as Record<string, unknown>, { ...input.context, userMessage: input.message }),
                        new Promise((_, reject) =>
                            setTimeout(() => reject(new Error(`Tool ${fc.name} timed out after ${toolTimeoutMs}ms`)), toolTimeoutMs)
                        )
                    ])
                    const elapsed = Date.now() - toolStart
                    console.log(`[TOOL] ${fc.name} end +${elapsed}ms`)
                    toolCallLog.push({ name: fc.name, status: 'done', result })
                    return {
                        functionResponse: {
                            name: fc.name,
                            response: { result },
                        },
                    } as Part
                } catch (err) {
                    const elapsed = Date.now() - toolStart
                    const errorMsg = err instanceof Error ? err.message : 'Tool execution failed'
                    console.warn(`[TOOL] ${fc.name} failed (+${elapsed}ms): ${errorMsg}`)
                    toolCallLog.push({ name: fc.name, status: 'error' })
                    return {
                        functionResponse: {
                            name: fc.name,
                            response: { error: errorMsg },
                        },
                    } as Part
                }
            })
        )

        // Gemini 3.6 expects function responses in 'user' role
        contents.push({ role: 'user', parts: toolResultParts })
    }

    // ─── Extract structured data from tool results ─────
    const museums = extractMuseumsFromTools(toolCallLog)
    const itinerary = extractItineraryFromTools(toolCallLog)
    const booking = extractBookingFromTools(toolCallLog)
    const tripExtras = extractTripExtrasFromTools(toolCallLog)

    return {
        message: lastResponseText,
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
    const createCall = toolCalls.find(c => c.name === 'create_booking')
    if (createCall?.result) {
        return createCall.result
    }
    const confirmCall = toolCalls.find(c => c.name === 'confirm_booking_details')
    if (confirmCall?.result) {
        const res = confirmCall.result as { summary?: unknown; pendingConfirmationId?: string }
        return res.summary || res
    }
    return null
}

function extractTripExtrasFromTools(toolCalls: Array<{ name: string; result?: unknown }>) {
    const call = toolCalls.find(c => c.name === 'get_trip_extras')
    return call?.result ?? null
}

