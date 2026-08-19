/**
 * Wikipedia enrichment provider for museum context.
 * Uses the public MediaWiki REST API — no API key required.
 *
 * API docs: https://www.mediawiki.org/wiki/API:Main_page
 * Attribution: Content from Wikipedia (CC BY-SA 3.0). Source links must be visible.
 *
 * DO NOT scrape HTML. All data is fetched via the official JSON API.
 */
import axios from 'axios'
import { SimpleCache } from '../utils/simpleCache'

const WIKI_API = 'https://en.wikipedia.org/w/api.php'
const TIMEOUT_MS = 8_000
const USER_AGENT = 'MUSE-SIH2026/1.0 (github.com/muse-sih2026; museum-ticketing-platform)'

// ─── Cache — 60 minute TTL per Wikipedia article ─────────────────────────────
const wikiCache = new SimpleCache<WikipediaResult | null>(60)

export interface WikipediaResult {
    title: string
    url: string
    extract: string      // Short plain-text extract (no HTML)
    thumbnailUrl?: string
}

// ─── MediaWiki API response types ────────────────────────────────────────────

interface MwSearchResult {
    pageid: number
    title: string
    snippet: string
}

interface MwSearchResponse {
    query?: {
        search?: MwSearchResult[]
    }
}

interface MwPageInfo {
    pageid: number
    title: string
    extract?: string
    canonicalurl?: string
    thumbnail?: { source: string; width: number; height: number }
    pageimage?: string
}

interface MwQueryResponse {
    query?: {
        pages?: Record<string, MwPageInfo>
    }
}

// ─── Shared axios instance ────────────────────────────────────────────────────

const wikiAxios = axios.create({
    baseURL: WIKI_API,
    timeout: TIMEOUT_MS,
    headers: {
        'User-Agent': USER_AGENT,
        'Accept': 'application/json',
    },
})

// ─── Core search logic ────────────────────────────────────────────────────────

/**
 * Step 1: search for the best matching Wikipedia article.
 * Returns the pageId of the best result, or null if none looks relevant.
 */
async function searchWikipedia(query: string): Promise<number | null> {
    const res = await wikiAxios.get<MwSearchResponse>('', {
        params: {
            action: 'query',
            list: 'search',
            srsearch: query,
            srnamespace: 0,
            srlimit: 5,
            format: 'json',
            origin: '*',
        },
    })

    const results = res.data.query?.search ?? []
    if (results.length === 0) return null

    // Pick the best result — prefer title that contains key words from query
    const queryLower = query.toLowerCase()
    const queryWords = queryLower.split(/\s+/).filter(w => w.length > 3)

    // Exclude results that look totally unrelated (e.g., a person's biography for a museum query)
    const museumKeywords = ['museum', 'gallery', 'centre', 'center', 'institute', 'sangrahalaya',
        'heritage', 'archive', 'collection', 'memorial', 'house', 'palace', 'fort', 'archaeological']

    for (const r of results) {
        const titleLower = r.title.toLowerCase()
        const snippetLower = r.snippet.toLowerCase()

        // A result is relevant if its title or snippet contains museum-related keywords
        // OR if enough query words appear in the title
        const hasMuseumKeyword = museumKeywords.some(k => titleLower.includes(k) || snippetLower.includes(k))
        const titleMatchScore = queryWords.filter(w => titleLower.includes(w)).length
        const titleMatchRatio = queryWords.length > 0 ? titleMatchScore / queryWords.length : 0

        if (hasMuseumKeyword || titleMatchRatio >= 0.5) {
            return r.pageid
        }
    }

    // If nothing matched our filters, weak confidence — return null
    console.log(`[MUSE Wikipedia] No confident match for query: "${query}"`)
    return null
}

/**
 * Step 2: fetch extract, thumbnail, and canonical URL for a pageId.
 */
async function fetchPageDetails(pageId: number): Promise<WikipediaResult | null> {
    const res = await wikiAxios.get<MwQueryResponse>('', {
        params: {
            action: 'query',
            pageids: pageId,
            prop: 'extracts|pageimages|info',
            exintro: true,          // Only introductory text
            explaintext: true,      // Plain text, no HTML
            exsentences: 5,         // Max 5 sentences
            piprop: 'thumbnail',
            pithumbsize: 800,
            inprop: 'url',          // Canonical URL
            format: 'json',
            origin: '*',
        },
    })

    const pages = res.data.query?.pages
    if (!pages) return null

    const page = Object.values(pages)[0]
    if (!page || page.pageid === -1) return null

    const extract = (page.extract ?? '').trim()
    if (!extract || extract.length < 30) return null // Too short to be useful

    return {
        title: page.title,
        url: page.canonicalurl ?? `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title)}`,
        extract,
        thumbnailUrl: page.thumbnail?.source,
    }
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Enrich a museum with Wikipedia data.
 *
 * Matching strategy:
 * 1. Build a query: "{museum.name} {museum.location.city} museum"
 * 2. Search Wikipedia for best match
 * 3. Reject clearly irrelevant results
 * 4. Return extract + thumbnail + URL or null on weak match
 *
 * Cache key: wikipedia:{name}:{city} — 60 min TTL
 */
export async function enrichMuseumWithWikipedia(
    museumName: string,
    city?: string,
    country?: string
): Promise<WikipediaResult | null> {
    // Build stable cache key from normalized name + city
    const normalizedName = museumName.toLowerCase().trim()
    const normalizedCity = (city ?? '').toLowerCase().trim()
    const cacheKey = `wikipedia:${normalizedName}:${normalizedCity}`

    const cached = wikiCache.get(cacheKey)
    if (cached !== undefined) {
        if (cached) console.log('[MUSE Wikipedia] Cache HIT:', cacheKey)
        return cached  // null means "already tried and got no result"
    }

    // Build search query: name + city + "museum" hint
    const locationParts = [city, country].filter(Boolean).join(', ')
    const searchQuery = locationParts
        ? `${museumName} ${locationParts}`
        : museumName

    console.log(`[MUSE Wikipedia] Searching: "${searchQuery}"`)

    try {
        const pageId = await searchWikipedia(searchQuery)
        if (!pageId) {
            wikiCache.set(cacheKey, null)
            return null
        }

        const details = await fetchPageDetails(pageId)
        if (!details) {
            wikiCache.set(cacheKey, null)
            return null
        }

        console.log(`[MUSE Wikipedia] Enriched "${museumName}" → "${details.title}"`)
        wikiCache.set(cacheKey, details)
        return details
    } catch (err) {
        // Wikipedia enrichment is non-fatal — log and return null
        console.error('[MUSE Wikipedia] Enrichment failed for', museumName, ':', (err as Error).message)
        wikiCache.set(cacheKey, null)  // Cache the failure to avoid retries
        return null
    }
}
