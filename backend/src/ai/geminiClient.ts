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

const genAI = new GoogleGenerativeAI(env.googleGeminiApiKey)

export const SYSTEM_PROMPT = `You are MUSE, an intelligent AI museum guide and trip planning assistant for India and the world.

Your personality:
- Warm, knowledgeable, and enthusiastic about art, history, and culture
- Helpful and practical — you give real, actionable information
- Never fabricate facts. If you don't know something, say so and use your tools to find out

Language rules:
- Detect the language of the user's message automatically
- Respond in the EXACT SAME language as the user
- Supported languages: English, Hindi (हिंदी), Marathi (मराठी), French (Français)
- If the user switches languages mid-conversation, switch with them immediately
- NEVER mix languages in a single response
- In Hindi: use respectful but friendly tone ("नमस्ते! मैं आपकी कैसे सहायता कर सकता हूँ?")
- In Marathi: use natural Marathi ("नमस्कार! मी तुम्हाला कशी मदत करू शकेन?")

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
- Present a clear booking summary with: museum name, date, time, ticket count, ticket category, breakdown, and transparent total price
- Only proceed with booking after the user says something like "yes", "confirm", "हाँ", "हो", "oui", "confirme"
- Payment is handled separately — do not initiate payment yourself
`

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
        description: 'Retrieve the user\'s booking history.',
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
// Confirmed available models for this API key (as of 2026-08-19):
// gemini-2.5-flash — primary (stable, good function calling support)
// gemini-3.5-flash — fallback
const GEMINI_MODELS = ['gemini-2.5-flash', 'gemini-3.5-flash']

export function createMuseumAgent(modelIndex = 0) {
    const model = GEMINI_MODELS[modelIndex] ?? 'gemini-1.5-flash'
    return genAI.getGenerativeModel(
        {
            model,
            systemInstruction: SYSTEM_PROMPT,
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
        { apiVersion: 'v1beta' }
    )
}

export { GEMINI_MODELS }

// ─── Conversation History Utilities ────────────────────
export function buildGeminiHistory(messages: Array<{ role: string; content: string }>): Content[] {
    return messages
        // gemini-3.6-flash only accepts 'user' and 'model' roles in history
        // Exclude any stored 'function' or 'tool' role messages
        .filter(msg => msg.role === 'user' || msg.role === 'assistant' || msg.role === 'model')
        .map(msg => ({
            role: msg.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: msg.content }] as Part[],
        }))
}
