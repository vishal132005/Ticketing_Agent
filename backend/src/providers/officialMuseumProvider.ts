import supabase from '../config/supabase'
import type { Museum } from '../utils/normalizeMuseum'

export interface OfficialMuseumData {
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
    events?: Array<{ title: string; dateRange: string; description: string; sourceUrl?: string }>
    ticketInfo?: {
        partner: boolean
        currency?: string
        ticketTypes?: Array<{ name: string; price: number }>
    }
}

/**
 * Fetches verified official museum data from the MUSE Supabase database.
 * This represents manually verified data or live API operator data.
 */
export async function getOfficialMuseumData(osmId?: string, museumName?: string): Promise<OfficialMuseumData | null> {
    if (!osmId && !museumName) return null

    try {
        let query = supabase.from('museum_enrichment').select('*')

        if (osmId) {
            query = query.eq('external_id', osmId)
        } else if (museumName) {
            // Fallback to exact name match if osmId isn't mapped
            query = query.eq('museum_name', museumName)
        }

        const { data, error } = await query.maybeSingle()

        if (error || !data) {
            return null
        }

    // Map DB fields to OfficialMuseumData
    return {
        galleries: data.galleries || undefined,
        officialSource: {
            website: data.official_website || undefined,
            bookingUrl: data.official_booking_url || undefined,
            eventsUrl: data.official_events_url || undefined,
            lastVerifiedAt: data.last_verified_at || undefined,
        },
        visitorInfo: {
            openingHours: data.opening_hours || undefined,
            photographyRules: data.photography_rules || undefined,
            accessibility: data.accessibility_info ? [data.accessibility_info] : undefined,
        },
        events: data.events_json || undefined,
        ticketInfo: {
            partner: data.is_partner || false,
            currency: data.currency || 'INR',
            ticketTypes: [
                ...(data.ticket_price_adult ? [{ name: 'Adult', price: data.ticket_price_adult }] : []),
                ...(data.ticket_price_child ? [{ name: 'Child', price: data.ticket_price_child }] : []),
                ...(data.ticket_price_senior ? [{ name: 'Senior', price: data.ticket_price_senior }] : []),
            ]
        }
    }
    } catch (err) {
        console.warn('[MUSE OfficialProvider] Failed to fetch official museum data:', (err as Error).message)
        return null
    }
}
