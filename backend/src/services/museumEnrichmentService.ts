/**
 * Museum enrichment from Supabase.
 * Provides ticket prices, curated descriptions that OSM/Google don't have.
 *
 * Lookup strategy (in order):
 * 1. Match by external_id (OSM IDs like "osm:node:123") — new schema column
 * 2. Fall back to google_place_id (legacy records) — backwards compatible
 */
import supabase from '../config/supabase'

export interface MuseumEnrichment {
    description?: string
    ticketPriceAdult?: number
    ticketPriceChild?: number
    ticketPriceSenior?: number
    currency?: string
    freeEntry?: boolean
    bookingUrl?: string
}

export async function getMuseumEnrichment(id: string): Promise<MuseumEnrichment | null> {
    // Determine which column to query based on ID format
    const isOsmId = id.startsWith('osm:')

    try {
        let data: Record<string, unknown> | null = null

        if (isOsmId) {
            // Try external_id column first (new OSM-aware schema)
            const res = await supabase
                .from('museum_enrichment')
                .select('description, ticket_price_adult, ticket_price_child, ticket_price_senior, currency, free_entry, booking_url')
                .eq('external_id', id)
                .maybeSingle()
            data = res.data as Record<string, unknown> | null
        } else {
            // Legacy: Google Place ID lookup
            const res = await supabase
                .from('museum_enrichment')
                .select('description, ticket_price_adult, ticket_price_child, ticket_price_senior, currency, free_entry, booking_url')
                .eq('google_place_id', id)
                .maybeSingle()
            data = res.data as Record<string, unknown> | null
        }

        if (!data) return null

        return {
            description: data['description'] as string | undefined,
            ticketPriceAdult: data['ticket_price_adult'] as number | undefined,
            ticketPriceChild: data['ticket_price_child'] as number | undefined,
            ticketPriceSenior: data['ticket_price_senior'] as number | undefined,
            currency: (data['currency'] as string | undefined) ?? 'INR',
            freeEntry: data['free_entry'] as boolean | undefined,
            bookingUrl: data['booking_url'] as string | undefined,
        }
    } catch {
        // Non-fatal — enrichment is supplementary data
        return null
    }
}
