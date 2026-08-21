// ─── Museum Types ──────────────────────────────────────
export type MuseumSource = 'google_places' | 'supabase' | 'combined'

export interface OpeningHours {
    isOpen?: boolean
    periods?: Array<{
        open: { day: number; time: string }
        close?: { day: number; time: string }
    }>
    weekdayText?: string[]
}

export interface TicketInfo {
    adult?: number
    child?: number
    senior?: number
    currency?: string
    freeEntry?: boolean
    bookingRequired?: boolean
    bookingUrl?: string
    partner?: boolean
    ticketTypes?: Array<{ name: string; price: number }>
}

export interface MuseumAIProfile {
    summary?: string
    bestFor?: string[]
    historicalSignificance?: string
    highlights?: string[]
    recommendedDuration?: number // minutes
}

export interface MuseumEvent {
    id?: string
    title: string
    description: string
    dateRange: string
    sourceUrl?: string
}

export interface Museum {
    id: string
    name: string
    description?: string
    location: {
        latitude: number
        longitude: number
        address?: string
        city?: string
        country?: string
    }
    distanceMeters?: number
    distanceKm?: number
    rating?: number
    reviewCount?: number
    photos: string[]
    categories: string[]
    openingHours?: OpeningHours
    website?: string
    phone?: string
    source: MuseumSource
    aiProfile?: MuseumAIProfile
    events?: MuseumEvent[]
    ticketInfo?: TicketInfo
    googlePlaceId?: string
    osmId?: string
    shortDescription?: string
    heroImage?: string
    images?: Array<{
        url: string
        thumbnailUrl: string
        title: string
        sourceUrl: string
        width?: number
        height?: number
    }>
    wikipedia?: {
        title: string
        url: string
        extract: string
        thumbnailUrl?: string
        wikidataId?: string
    }
    highlights?: string[]
    galleries?: string[]
    officialSource?: {
        website?: string
        bookingUrl?: string
        eventsUrl?: string
        lastVerifiedAt?: string
    }
    visitorInfo?: {
        openingHours?: string[]
        accessibility?: string[]
        photographyRules?: string
    }
}

// ─── Location Types ────────────────────────────────────
export type LocationContextType = 'current' | 'destination' | 'selected' | 'search'

export interface LocationContext {
    type: LocationContextType
    latitude: number
    longitude: number
    city?: string
    country?: string
    address?: string
}

// ─── Trip Types ────────────────────────────────────────
export type TravelGroup = 'solo' | 'couple' | 'family' | 'friends' | 'group'

export interface TripPreferences {
    destination: string
    destinationLocation?: LocationContext
    startDate?: string
    endDate?: string
    durationDays?: number
    interests: string[]
    travelGroup: TravelGroup
    budgetLevel?: 'budget' | 'moderate' | 'luxury'
    accessibility?: boolean
    language?: string
}

export interface ItineraryItem {
    id: string
    museumId?: string
    museum?: Museum
    dayNumber: number
    startTime: string
    endTime?: string
    visitDurationMinutes?: number
    travelTimeMinutes?: number
    travelDistanceMeters?: number
    notes?: string
    type: 'museum' | 'transit' | 'meal' | 'rest'
    sortOrder: number
}

export interface ItineraryDay {
    dayNumber: number
    date?: string
    items: ItineraryItem[]
}

export interface Itinerary {
    id: string
    tripId?: string
    title: string
    summary?: string
    language: string
    days: ItineraryDay[]
    createdAt?: string
}

export interface Trip {
    id: string
    userId?: string
    destination: string
    startDate?: string
    endDate?: string
    durationDays: number
    travelGroup: TravelGroup
    interests: string[]
    preferences?: TripPreferences
    itinerary?: Itinerary
    createdAt?: string
}

// ─── Trip Extras (MCP) ─────────────────────────────────
export interface TripExtraPlace {
    name: string
    category: 'restaurant' | 'cafe' | 'parking' | 'attraction'
    distanceMeters: number
    walkingMinutes: number
    rating?: number
    address?: string
    openingHours?: string
}

export interface TripExtraWeather {
    date: string
    temperature: number
    summary: string
    precipitationProbability: number
}

export interface TripExtras {
    nearbyPlaces: TripExtraPlace[]
    weather?: TripExtraWeather
}

// ─── Chat Types ────────────────────────────────────────
export type MessageRole = 'user' | 'assistant' | 'system'

export type AIThinkingStatus =
    | 'thinking'
    | 'searching_museums'
    | 'checking_details'
    | 'planning_route'
    | 'creating_itinerary'
    | 'done'

export interface ToolCall {
    id: string
    name: string
    status: 'pending' | 'running' | 'done' | 'error'
    result?: unknown
}

export interface SuggestedAction {
    label: string
    action: string
    params?: Record<string, string>
}

export interface Citation {
    source: string
    title: string
    url?: string
}

export interface BookingSummary {
    // Pre-confirmation state (shown in BookingConfirmationCard)
    pendingConfirmationId?: string
    // Post-confirmation state (persisted booking)
    bookingId?: string
    bookingReference?: string
    /** Durable booking status from the database */
    status?: BookingStatus
    // Common fields
    museumId?: string
    museumName?: string
    date?: string
    displayDate?: string
    time?: string
    ticketCount?: number
    ticketType?: string
    pricePerTicket?: number
    totalAmount?: number
    currency?: string
}

export interface AIResponse {
    message: string
    language: string
    intent?: string
    museums?: Museum[]
    itinerary?: Itinerary
    tripExtras?: TripExtras
    booking?: BookingSummary | null
    activeMuseum?: Museum | null
    suggestedActions?: SuggestedAction[]
    citations?: Citation[]
    toolCalls?: ToolCall[]
}

export interface ChatMessage {
    id: string
    sessionId: string
    role: MessageRole
    content: string
    language: string
    aiResponse?: AIResponse
    toolCalls?: ToolCall[]
    createdAt: string
}

export interface ChatSession {
    id: string
    userId?: string
    language: string
    title?: string
    /** OSM museum ID (e.g. "osm:way:12345") — used to restore museum context */
    activeMuseumId?: string | null
    messages: ChatMessage[]
    createdAt: string
    updatedAt?: string | null
}

// ─── Booking Types ─────────────────────────────────────
export type BookingStatus =
    | 'pending_confirmation'
    | 'pending_payment'
    | 'confirmed'
    | 'used'
    | 'cancelled'
    | 'refunded'

export interface Booking {
    id: string
    userId: string
    museumId: string
    museumName?: string
    museum?: Museum
    bookingReference: string
    visitDate: string
    visitTime?: string
    visitorCount: number
    ticketType?: string
    amount?: number
    currency?: string
    status: BookingStatus
    paymentId?: string
    ticket?: Ticket
    tickets?: Ticket[]
    qrDataUrl?: string | null
    createdAt: string
    updatedAt?: string
}

export interface Ticket {
    id: string
    bookingId: string
    qrToken: string
    ticketNumber: string
    status: 'valid' | 'used' | 'cancelled'
    qrDataUrl?: string | null
    createdAt?: string
}

export interface Receipt {
    receiptNumber: string
    bookingReference: string
    museumName: string
    visitDate: string
    visitTime?: string
    ticketType: string
    visitorCount: number
    amount: number
    currency: string
    paymentId: string
    paymentStatus: string
    paymentMethod: string
    paidAt: string
}

export interface PaymentInitiateResponse {
    keyId: string
    orderId: string
    amount: number
    currency: string
    bookingId: string
    bookingReference: string
    museumName: string
    prefill: {
        name: string
        email: string
        contact: string
    }
}

export interface PaymentVerifyResponse {
    success: boolean
    booking: Booking
    ticket: Ticket
    receipt: Receipt
}

// ─── User Types ────────────────────────────────────────
import { SUPPORTED_LANGUAGE_CODES } from '../lib/languages'

export type AppLanguage = typeof SUPPORTED_LANGUAGE_CODES[number]

export interface UserPreferences {
    interests: string[]
    travelPreferences: Record<string, unknown>
    accessibilityPreferences?: Record<string, boolean>
    preferredVisitDuration?: number
    preferredLanguage: AppLanguage
}

export interface UserProfile {
    id: string
    email: string
    fullName?: string
    avatarUrl?: string
    preferredLanguage: AppLanguage
    preferences?: UserPreferences
    createdAt?: string
}

// ─── API Types ─────────────────────────────────────────
export interface APIError {
    code: string
    message: string
    details?: unknown
}

export interface PaginatedResponse<T> {
    data: T[]
    total: number
    page: number
    limit: number
    hasMore: boolean
}

export interface NearbyMuseumsParams {
    lat: number
    lng: number
    radius?: number
    limit?: number
}

export interface SearchMuseumsParams {
    query: string
    location?: LocationContext
    limit?: number
}
