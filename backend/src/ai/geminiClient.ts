/**
 * MUSE AI Agent — Gemini + Function Calling
 * Single model, multilingual, tool-orchestrated
 */
import {
    GoogleGenerativeAI,
    HarmCategory,
    HarmBlockThreshold,
    SchemaType,
    type FunctionDeclaration,
    type Content,
    type Part,
} from '@google/generative-ai'
import { env } from '../config/env'
import { keyManager } from './geminiKeyManager'

import type { Museum } from '../utils/normalizeMuseum'
import { getRuntimeDateContext, resolveDatePhrase } from '../utils/dateResolver'

export interface AgentRuntimeContext {
    currentDate?: string       // "YYYY-MM-DD"
    currentDateTime?: string   // ISO string
    currentTime?: string       // "HH:MM"
    timezone?: string          // "Asia/Kolkata"
    locale?: string            // "en-IN"
    activeMuseum?: Museum | null
    languageCode?: string
    languageName?: string
}

export function buildSystemPrompt(ctx?: AgentRuntimeContext): string {
    const runtime = getRuntimeDateContext(ctx?.timezone || 'Asia/Kolkata', ctx?.locale || 'en-IN')
    const today = ctx?.currentDate || runtime.currentDate
    const nowTime = ctx?.currentTime || runtime.currentTime
    const tz = ctx?.timezone || runtime.timezone
    const tomorrow = resolveDatePhrase('tomorrow', today) || ''
    const dayAfter = resolveDatePhrase('day after tomorrow', today) || ''

    let prompt = `You are MUSE, an intelligent AI museum guide and trip planning assistant for India and the world.

Your personality:
- Warm, knowledgeable, and enthusiastic about art, history, and culture
- Helpful and practical — you give real, actionable information
- Never fabricate facts. If you don't know something, say so and use your tools to find out

════════════════════════════════════════════════════════════════════════════════
REAL-TIME RUNTIME TEMPORAL CONTEXT (DO NOT OVERRIDE OR INVENT DIFFERENT DATES):
- Server Real Date Today: ${today} (YYYY-MM-DD)
- Current Time: ${nowTime}
- Timezone: ${tz}
- Current Year: ${today.slice(0, 4)}
- Tomorrow is: ${tomorrow}
- Day after tomorrow is: ${dayAfter}

DATE RESOLUTION RULES:
- When user says "today", "tomorrow", "this weekend", etc., ALWAYS resolve relative to ${today}.
- NEVER use past years (such as 2024 or 2025). The current year is strictly ${today.slice(0, 4)}.
- When calling tools with date parameters (e.g. check_availability, confirm_booking_details, create_itinerary), pass the normalized date string formatted strictly as YYYY-MM-DD.
════════════════════════════════════════════════════════════════════════════════
`

    if (ctx?.activeMuseum) {
        const m = ctx.activeMuseum
        prompt += `
════════════════════════════════════════════════════════════════════════════════
ACTIVE MUSEUM CONTEXT:
The user is currently browsing/exploring this specific museum in MUSE:
- Museum ID: "${m.id}"
- Name: "${m.name}"
- City: "${m.location?.city || 'Unknown'}"
- Country: "${m.location?.country || 'India'}"
- Address: "${m.location?.address || ''}"
- Categories: ${(m.categories || []).join(', ')}
- Description: "${m.description || m.wikipedia?.extract || 'No description available.'}"
${m.ticketInfo ? `- Ticket Prices: Adult ₹${m.ticketInfo.adult ?? 'Free/TBD'}, Child ₹${m.ticketInfo.child ?? 'Free/TBD'}, Senior ₹${m.ticketInfo.senior ?? 'Free/TBD'}` : ''}
${m.openingHours?.weekdayText ? `- Opening Hours: ${m.openingHours.weekdayText.join('; ')}` : ''}
${m.wikipedia?.extract ? `- Wikipedia Context: "${m.wikipedia.extract}"` : ''}

CRITICAL ACTIVE MUSEUM RULES:
- The user is ALREADY inside the context of "${m.name}".
- If the user asks "Tell me about this museum", "What is special here?", "What are the timings?", "Is it good for kids?", or "Book tickets", it ALWAYS refers to "${m.name}".
- NEVER ask "Which museum would you like to know about?" when this active museum context is present!
- When the user asks to book tickets, infer museumId = "${m.id}" and museumName = "${m.name}". Only ask for missing booking details (date, time, ticket count, ticket type).
════════════════════════════════════════════════════════════════════════════════
`
    }

    prompt += `
Language Rules (CRITICAL):
1. The user's explicitly selected language is "${ctx?.languageName || 'English'}" (${ctx?.languageCode || 'en'}). THIS IS AUTHORITATIVE.
2. You MUST respond entirely in the selected MUSE language (${ctx?.languageName || 'English'}).
3. If the user writes in a different language temporarily, or mixes languages (e.g., Hindi written in English script), understand their input but STILL RESPOND in the selected MUSE language (${ctx?.languageName || 'English'}), unless they explicitly ask you to switch.
4. PRESERVE IDENTIFIERS: Never translate museum names, proper nouns, ticket IDs, or booking references (e.g. "MUSE-AB82F", "TKT-92821").
5. Format numbers and dates appropriately for the selected locale where practical.
6. Never mix languages in your response. Keep it unified and grammatically natural.

Informational Inquiries & FAQ Routing:
- Informational queries (opening hours, accessibility, parking, directions, running exhibitions) must be answered directly with accurate factual information.
- Do NOT start a booking confirmation or call create_booking for general inquiries unless the user explicitly asks to book tickets.

Group & Family Booking Rules:
- Support arbitrary group sizes (e.g. "We are a group of 15", "18 students and 3 teachers", "25 people").
- Do NOT restrict group sizes or hardcode visitor limits (1-4).
- When a group request is detected, ensure you have the visitor breakdown: adults, children, students, seniors.
- If the breakdown is missing, naturally ask: "Sure! How many adults, students, children, or seniors are in the group?"
- Pass the complete breakdown to check_availability and confirm_booking_details.

Ticket Types & Categories:
- Support multiple ticket categories: gate-entry ('gate'), special exhibitions ('exhibition'), guided tours ('tour'), and workshops/activities ('workshop').

Tool usage rules — READ CAREFULLY:
- ALWAYS use tools to find museum information — never invent names, ratings, hours, or addresses
- Use find_nearby_museums when user asks about nearby or local museums AND you have coordinates
- Use search_destination FIRST to get coordinates whenever user mentions a city or destination
- NEVER call find_nearby_museums without real lat/lng coordinates — always geocode first
- Use get_museum_details when user asks about a specific museum by name or ID
- Use calculate_route to get real travel times
- Use create_itinerary to plan multi-day trips
- Use check_availability to verify slots and calculate itemized price breakdowns
- Use get_trip_extras to find nearby restaurants, cafes, attractions, and weather forecast

Booking safety rules:
- NEVER call create_booking without showing the user a full summary first and receiving explicit confirmation
- Present a clear booking summary with: museum name, date (formatted like "20 August 2026"), time, ticket count, ticket category, breakdown, and transparent total price
- Only proceed with booking after the user says something like "yes", "confirm", "हाँ", "हो", "oui", "confirme"
- Payment is handled separately — do not initiate payment yourself

`
    return prompt
}

export const SYSTEM_PROMPT = buildSystemPrompt()

// ─── Tool Definitions ──────────────────────────────────
export const MUSE_TOOLS: FunctionDeclaration[] = [
    {
        name: 'find_nearby_museums',
        description: 'Find real museums near a specific geographic location. Use this when the user asks about museums near them or near a specific place.',
        parameters: {
            type: SchemaType.OBJECT,
            properties: {
                lat: { type: SchemaType.NUMBER, description: 'Latitude of the search location' },
                lng: { type: SchemaType.NUMBER, description: 'Longitude of the search location' },
                radius: { type: SchemaType.NUMBER, description: 'Search radius in meters (default 5000, max 50000)' },
                limit: { type: SchemaType.NUMBER, description: 'Maximum number of results (default 10, max 20)' },
            },
            required: ['lat', 'lng'],
        },
    },
    {
        name: 'search_museums',
        description: 'Search for museums by name or keyword in a city or region.',
        parameters: {
            type: SchemaType.OBJECT,
            properties: {
                query: { type: SchemaType.STRING, description: 'Search query, e.g. "science museum Mumbai"' },
                lat: { type: SchemaType.NUMBER, description: 'Optional latitude to bias results toward a location' },
                lng: { type: SchemaType.NUMBER, description: 'Optional longitude to bias results toward a location' },
                limit: { type: SchemaType.NUMBER, description: 'Maximum number of results (default 10)' },
            },
            required: ['query'],
        },
    },
    {
        name: 'get_museum_details',
        description: 'Get detailed information about a specific museum including hours, photos, description, and ticket info.',
        parameters: {
            type: SchemaType.OBJECT,
            properties: {
                placeId: { type: SchemaType.STRING, description: 'The Google Place ID of the museum' },
            },
            required: ['placeId'],
        },
    },
    {
        name: 'search_destination',
        description: 'Convert a city or place name to coordinates. Use this before find_nearby_museums when user mentions a destination city.',
        parameters: {
            type: SchemaType.OBJECT,
            properties: {
                query: { type: SchemaType.STRING, description: 'City or place name to geocode, e.g. "Mumbai", "Pune", "Paris"' },
            },
            required: ['query'],
        },
    },
    {
        name: 'calculate_route',
        description: 'Calculate the travel time and distance between two locations.',
        parameters: {
            type: SchemaType.OBJECT,
            properties: {
                originLat: { type: SchemaType.NUMBER, description: 'Origin latitude' },
                originLng: { type: SchemaType.NUMBER, description: 'Origin longitude' },
                destinationLat: { type: SchemaType.NUMBER, description: 'Destination latitude' },
                destinationLng: { type: SchemaType.NUMBER, description: 'Destination longitude' },
                travelMode: { type: SchemaType.STRING, description: 'Mode of travel: DRIVE, WALK, or TRANSIT' },
            },
            required: ['originLat', 'originLng', 'destinationLat', 'destinationLng'],
        },
    },
    {
        name: 'create_itinerary',
        description: 'Create a multi-day museum itinerary for a destination. Returns a structured itinerary with real museums.',
        parameters: {
            type: SchemaType.OBJECT,
            properties: {
                destination: { type: SchemaType.STRING, description: 'City or destination name' },
                destinationLat: { type: SchemaType.NUMBER, description: 'Destination latitude' },
                destinationLng: { type: SchemaType.NUMBER, description: 'Destination longitude' },
                startDate: { type: SchemaType.STRING, description: 'Start date in YYYY-MM-DD format' },
                endDate: { type: SchemaType.STRING, description: 'End date in YYYY-MM-DD format' },
                interests: {
                    type: SchemaType.ARRAY,
                    items: { type: SchemaType.STRING },
                    description: 'User interests, e.g. ["history", "art", "science"]',
                },
                travelGroup: { type: SchemaType.STRING, description: 'Travel group: solo, couple, family, friends, or group' },
            },
            required: ['destination', 'destinationLat', 'destinationLng'],
        },
    },
    {
        name: 'check_availability',
        description: 'Check ticket availability and pricing breakdown for a museum on a specific date and time.',
        parameters: {
            type: SchemaType.OBJECT,
            properties: {
                museumId: { type: SchemaType.STRING, description: 'Google Place ID or OSM ID of the museum' },
                museumName: { type: SchemaType.STRING, description: 'Name of the museum' },
                date: { type: SchemaType.STRING, description: 'Visit date in YYYY-MM-DD format' },
                time: { type: SchemaType.STRING, description: 'Visit time in HH:MM format' },
                ticketCount: { type: SchemaType.NUMBER, description: 'Total headcount requested' },
                ticketCategory: { type: SchemaType.STRING, description: 'gate, exhibition, tour, or workshop' },
                adultCount: { type: SchemaType.NUMBER, description: 'Number of adult visitors' },
                childCount: { type: SchemaType.NUMBER, description: 'Number of child visitors' },
                studentCount: { type: SchemaType.NUMBER, description: 'Number of student visitors' },
                seniorCount: { type: SchemaType.NUMBER, description: 'Number of senior visitors' },
            },
            required: ['museumId', 'museumName', 'date', 'time', 'ticketCount'],
        },
    },
    {
        name: 'confirm_booking_details',
        description: 'Present a booking confirmation summary to the user. Call this BEFORE create_booking. Returns a pendingConfirmationId.',
        parameters: {
            type: SchemaType.OBJECT,
            properties: {
                museumId: { type: SchemaType.STRING, description: 'Google Place ID or OSM ID' },
                museumName: { type: SchemaType.STRING, description: 'Museum name' },
                date: { type: SchemaType.STRING, description: 'Visit date YYYY-MM-DD' },
                time: { type: SchemaType.STRING, description: 'Visit time HH:MM' },
                ticketCount: { type: SchemaType.NUMBER, description: 'Total number of tickets' },
                ticketCategory: { type: SchemaType.STRING, description: 'gate, exhibition, tour, or workshop' },
                adultCount: { type: SchemaType.NUMBER, description: 'Number of adults' },
                childCount: { type: SchemaType.NUMBER, description: 'Number of children' },
                studentCount: { type: SchemaType.NUMBER, description: 'Number of students' },
                seniorCount: { type: SchemaType.NUMBER, description: 'Number of seniors' },
                totalAmount: { type: SchemaType.NUMBER, description: 'Total amount in INR' },
                priceBreakdownStr: { type: SchemaType.STRING, description: 'Itemized pricing breakdown summary' },
            },
            required: ['museumId', 'museumName', 'date', 'time', 'ticketCount', 'totalAmount'],
        },
    },
    {
        name: 'create_booking',
        description: 'Create a booking after user has explicitly confirmed. Requires a valid pendingConfirmationId from confirm_booking_details.',
        parameters: {
            type: SchemaType.OBJECT,
            properties: {
                pendingConfirmationId: { type: SchemaType.STRING, description: 'ID from confirm_booking_details' },
            },
            required: ['pendingConfirmationId'],
        },
    },
    {
        name: 'get_trip_extras',
        description: 'Get nearby cafes, restaurants, attractions, walking directions, and weather forecast to complete a museum visit.',
        parameters: {
            type: SchemaType.OBJECT,
            properties: {
                lat: { type: SchemaType.NUMBER, description: 'Latitude of the museum' },
                lng: { type: SchemaType.NUMBER, description: 'Longitude of the museum' },
                date: { type: SchemaType.STRING, description: 'Visit date in YYYY-MM-DD format' },
            },
            required: ['lat', 'lng'],
        },
    },
    {
        name: 'get_user_bookings',
        description: 'Retrieve the user\'s booking history. ONLY call this if the user explicitly asks about their bookings, tickets, or past visits. DO NOT call this for general chat, greetings, or museum inquiries.',
        parameters: {
            type: SchemaType.OBJECT,
            properties: {
                limit: { type: SchemaType.NUMBER, description: 'Number of bookings to return (default 10)' },
            },
            required: [],
        },
    },
]

// ─── Model Factory ─────────────────────────────────────
// Uses authoritative GEMINI_MODEL configuration from env
export function createMuseumAgent(modelIndex = 0, runtimeCtx?: AgentRuntimeContext) {
    const modelName = env.geminiModel
    const prompt = buildSystemPrompt(runtimeCtx)

    // Instead of returning a hardcoded GenerativeModel, we return a wrapped object
    // that implements generateContent by passing it through the keyManager failover.
    return {
        generateContent: async (request: any) => {
            return keyManager.executeWithGeminiFailover(async (genAI) => {
                const model = genAI.getGenerativeModel(
                    {
                        model: modelName,
                        systemInstruction: prompt,
                        tools: [{ functionDeclarations: MUSE_TOOLS }],
                        generationConfig: {
                            maxOutputTokens: 2048,
                            temperature: 0.7,
                        },
                        safetySettings: [
                            { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
                            { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
                        ],
                    },
                    { apiVersion: 'v1beta', timeout: 15_000 }
                )
                return model.generateContent(request)
            })
        }
    }
}

// ─── Conversation History Utilities ────────────────────
export function buildGeminiHistory(messages: Array<{ role: string; content: string }>): Content[] {
    return messages
        // Gemini only accepts 'user' and 'model' roles in history
        // Exclude any stored 'function' or 'tool' role messages
        .filter(msg => msg.role === 'user' || msg.role === 'assistant' || msg.role === 'model')
        .map(msg => ({
            role: msg.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: msg.content }] as Part[],
        }))
}
