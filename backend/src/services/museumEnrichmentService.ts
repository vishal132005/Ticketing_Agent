/**
 * Museum enrichment from Supabase.
 * Provides ticket prices, curated descriptions that OSM/Google don't have.
 *
 * Lookup strategy (in order):
 * 1. Match by external_id (OSM IDs like "osm:node:123") — new schema column
 * 2. Fall back to google_place_id (legacy records) — backwards compatible
 */
import supabase from '../config/supabase'
import { Museum, mergeWithEnrichment } from '../utils/normalizeMuseum'
import { enrichMuseumWithWikipedia } from '../providers/wikipediaProvider'
import { searchWikimediaCommons } from '../providers/wikimediaCommonsProvider'
import { SimpleCache } from '../utils/simpleCache'

import { getOfficialMuseumData } from '../providers/officialMuseumProvider'


// ─── Cache — 24 hour TTL for combined enrichment ─────────────────────────────
const combinedEnrichmentCache = new SimpleCache<Partial<Museum>>(24 * 60)

export async function getMuseumEnrichment(museumId: string): Promise<{
    museumId: string
    description?: string
    ticketPriceAdult?: number
    ticketPriceChild?: number
    ticketPriceSenior?: number
    currency?: string
    freeEntry?: boolean
    bookingUrl?: string
} | null> {
    if (!museumId) return null

    try {
        const { data, error } = await supabase
            .from('museum_enrichment')
            .select('*')
            .or(`external_id.eq.${museumId},google_place_id.eq.${museumId}`)
            .maybeSingle()

        if (error || !data) return null

        return {
            museumId,
            description: data.description ?? undefined,
            ticketPriceAdult: data.ticket_price_adult ?? undefined,
            ticketPriceChild: data.ticket_price_child ?? undefined,
            ticketPriceSenior: data.ticket_price_senior ?? undefined,
            currency: data.currency ?? 'INR',
            freeEntry: data.free_entry ?? false,
            bookingUrl: data.booking_url ?? data.official_booking_url ?? undefined,
        }
    } catch (err) {
        console.warn('[MUSE Enrichment] Failed to load museum enrichment:', err instanceof Error ? err.message : err)
        return null
    }
}

/**
 * Orchestrates Wikipedia, Wikimedia Commons, and Supabase enrichment in parallel.
 * Reconciles the data and updates the Museum object.
 */
export async function enrichMuseum(museum: Museum): Promise<Museum> {
    const cacheKey = `museum-enrichment:combined:${museum.id}`
    const cached = combinedEnrichmentCache.get(cacheKey)
    
    if (cached) {
        return {
            ...museum,
            ...cached
        }
    }

    // Run enrichments in parallel with a hard deadline of 5000ms
    const MAX_ENRICHMENT_MS = 5000;
    
    let officialData: any = null;
    let wikiData: any = null;
    let commonsData: any = null;

    const pOfficial = getOfficialMuseumData(museum.id, museum.name)
        .then(d => { officialData = d; })
        .catch(e => { console.warn('[MUSE Enrichment] Official err:', e.message); });
        
    const pWiki = enrichMuseumWithWikipedia(museum.name, museum.location?.city, museum.location?.country)
        .then(d => { wikiData = d; })
        .catch(e => { console.warn('[MUSE Enrichment] Wiki err:', e.message); });
        
    const pCommons = searchWikimediaCommons(museum.name, museum.location?.city)
        .then(d => { commonsData = d; })
        .catch(e => { console.warn('[MUSE Enrichment] Commons err:', e.message); });

    await Promise.race([
        Promise.all([pOfficial, pWiki, pCommons]),
        new Promise<void>(resolve => setTimeout(() => {
            console.warn(`[MUSE Enrichment] Hard timeout of ${MAX_ENRICHMENT_MS}ms reached for museum "${museum.name}". Returning partial results.`);
            resolve();
        }, MAX_ENRICHMENT_MS))
    ]);

    // [DEBUG LOGS]
    console.log(`\n[ENRICHMENT TRACE]\nmuseumName=${museum.name}`)
    console.log(`[WIKIPEDIA]\nmatched=${!!wikiData}\ntitle=${wikiData?.title}\nthumbnail=${!!wikiData?.thumbnailUrl}\nextract=${!!wikiData?.extract}\nwikidataId=${wikiData?.wikidataId}`)
    console.log(`[COMMONS]\nresultsCount=${commonsData?.length ?? 0}`)
    console.log(`[OFFICIAL]\nmatched=${!!officialData}`)
    // [END DEBUG LOGS]

    // Determine hero image
    const commonsImages = commonsData ?? []
    let heroImage = undefined
    if (commonsImages.length > 0) heroImage = commonsImages[0].thumbnailUrl || commonsImages[0].url
    else if (wikiData?.thumbnailUrl) heroImage = wikiData.thumbnailUrl
    else if (museum.photos && museum.photos.length > 0) heroImage = museum.photos[0]

    // Derive highlights from OSM categories and Wikipedia extract if needed
    // Simple rule-based factual derivation
    const highlights = new Set<string>()
    const categories = museum.categories || []
    if (categories.includes('Science Museum')) highlights.add('Science exhibits')
    if (categories.includes('Art Museum') || categories.includes('Art Gallery')) highlights.add('Art collection')
    if (categories.includes('Children\'s Museum')) highlights.add('Interactive exhibits')
    if (wikiData?.extract?.toLowerCase().includes('planetarium')) highlights.add('Planetarium')
    if (wikiData?.extract?.toLowerCase().includes('heritage')) highlights.add('Heritage site')

    const enrichmentUpdates: Partial<Museum> = {}

    // 1. Operational & Curated Data
    if (officialData?.galleries) enrichmentUpdates.galleries = officialData.galleries
    if (officialData?.officialSource) enrichmentUpdates.officialSource = officialData.officialSource
    if (officialData?.visitorInfo) enrichmentUpdates.visitorInfo = officialData.visitorInfo
    if (officialData?.events) enrichmentUpdates.events = officialData.events
    if (officialData?.ticketInfo) enrichmentUpdates.ticketInfo = officialData.ticketInfo

    // 2. Wikipedia (Historical/Cultural)
    if (wikiData) {
        enrichmentUpdates.wikipedia = {
            title: wikiData.title,
            url: wikiData.url,
            extract: wikiData.extract,
            thumbnailUrl: wikiData.thumbnailUrl,
            wikidataId: wikiData.wikidataId
        }
        enrichmentUpdates.shortDescription = wikiData.extract
    }

    // 3. Images (Commons > Wikipedia > Fallback)
    if (commonsImages.length > 0) {
        enrichmentUpdates.images = commonsImages
    }
    
    if (heroImage) enrichmentUpdates.heroImage = heroImage
    if (highlights.size > 0) enrichmentUpdates.highlights = Array.from(highlights)

    // Cache the enrichment updates
    combinedEnrichmentCache.set(cacheKey, enrichmentUpdates)

    Object.assign(museum, enrichmentUpdates)
    
    // [DEBUG LOGS]
    console.log(`[FINAL]\nheroImage=${!!museum.heroImage}\nimages=${museum.images?.length ?? 0}\nshortDescription=${!!museum.shortDescription}\nhighlights=${museum.highlights?.length ?? 0}\ngalleries=${museum.galleries?.length ?? 0}\nevents=${museum.events?.length ?? 0}\nticketInfo=${!!museum.ticketInfo}\n`)
    
    return museum
}
