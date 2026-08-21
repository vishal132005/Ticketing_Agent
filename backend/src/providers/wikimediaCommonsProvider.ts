/**
 * Wikimedia Commons enrichment provider for museum images.
 * Uses the public MediaWiki REST API — no API key required.
 *
 * API docs: https://www.mediawiki.org/wiki/API:Main_page
 * Attribution: Images from Wikimedia Commons. Source links must be preserved.
 */
import axios from 'axios'
import { SimpleCache } from '../utils/simpleCache'

const COMMONS_API = 'https://commons.wikimedia.org/w/api.php'
const TIMEOUT_MS = 5_000
const USER_AGENT = 'MUSE-SIH2026/1.0 (github.com/muse-sih2026; museum-ticketing-platform)'

// ─── Cache — 24 hour TTL per search ──────────────────────────────────────────
const commonsCache = new SimpleCache<WikimediaCommonsImage[] | null>(24 * 60)

export interface WikimediaCommonsImage {
    url: string
    thumbnailUrl: string
    title: string
    sourceUrl: string
    width?: number
    height?: number
}

// ─── MediaWiki API response types ────────────────────────────────────────────

interface MwImageInfo {
    url: string
    descriptionurl: string
    thumburl: string
    width: number
    height: number
    extmetadata?: {
        ObjectName?: { value: string }
        ImageDescription?: { value: string }
    }
}

interface MwPageInfo {
    pageid: number
    title: string
    imageinfo?: MwImageInfo[]
}

interface MwQueryResponse {
    query?: {
        pages?: Record<string, MwPageInfo>
    }
}

// ─── Shared axios instance ────────────────────────────────────────────────────

const commonsAxios = axios.create({
    baseURL: COMMONS_API,
    timeout: TIMEOUT_MS,
    headers: {
        'User-Agent': USER_AGENT,
        'Accept': 'application/json',
    },
})

// ─── Core search logic ────────────────────────────────────────────────────────

/**
 * Searches Wikimedia Commons for images matching the museum name and city.
 * Returns up to 5 images.
 */
export async function searchWikimediaCommons(
    museumName: string,
    city?: string
): Promise<WikimediaCommonsImage[] | null> {
    const normalizedName = museumName.toLowerCase().trim()
    const normalizedCity = (city ?? '').toLowerCase().trim()
    const cacheKey = `commons:${normalizedName}:${normalizedCity}`

    const cached = commonsCache.get(cacheKey)
    if (cached !== undefined) {
        if (cached) console.log('[MUSE Commons] Cache HIT:', cacheKey)
        return cached
    }

    // Build search query: name + city
    const searchQuery = city ? `${museumName} ${city}` : museumName
    console.log(`[MUSE Commons] Searching: "${searchQuery}"`)

    try {
        const res = await commonsAxios.get<MwQueryResponse>('', {
            params: {
                action: 'query',
                generator: 'search',
                gsrsearch: searchQuery,
                gsrnamespace: 6, // File namespace
                gsrlimit: 10,
                prop: 'imageinfo',
                iiprop: 'url|size|extmetadata',
                iiurlwidth: 800, // thumbnail width
                format: 'json',
                origin: '*',
            },
        })

        const pages = res.data.query?.pages
        if (!pages) {
            console.log(`[MUSE Commons] No images found for: "${searchQuery}"`)
            commonsCache.set(cacheKey, null)
            return null
        }

        const museumKeywords = ['museum', 'gallery', 'centre', 'center', 'institute', 'sangrahalaya',
            'heritage', 'archive', 'collection', 'memorial', 'house', 'palace', 'fort', 'interior', 'exterior', 'building']
        
        const queryWords = museumName.toLowerCase().split(/\s+/).filter(w => w.length > 3)

        const imagesWithScores: Array<{ image: WikimediaCommonsImage; score: number }> = []

        for (const page of Object.values(pages)) {
            if (!page.imageinfo || page.imageinfo.length === 0) continue

            const info = page.imageinfo[0]
            const titleLower = page.title.toLowerCase()
            const descLower = (info.extmetadata?.ImageDescription?.value ?? '').toLowerCase()

            // Exclude icons, logos, or flags if possible
            if (titleLower.includes('icon') || titleLower.includes('logo') || titleLower.includes('flag')) continue

            let score = 0

            // Exact or near-exact title match is best
            const titleMatchScore = queryWords.filter(w => titleLower.includes(w)).length
            const titleMatchRatio = queryWords.length > 0 ? titleMatchScore / queryWords.length : 0
            
            if (titleMatchRatio >= 0.8) score += 50
            else if (titleMatchRatio >= 0.5) score += 20

            // Description match
            const descMatchScore = queryWords.filter(w => descLower.includes(w)).length
            if (descMatchScore > 0) score += descMatchScore * 2

            // City bonus
            if (city && (titleLower.includes(city.toLowerCase()) || descLower.includes(city.toLowerCase()))) {
                score += 15
            }

            // Museum keyword bonus
            const hasMuseumKeyword = museumKeywords.some(k => titleLower.includes(k) || descLower.includes(k))
            if (hasMuseumKeyword) score += 5

            // Only accept images with a decent score (needs to match some query words or city heavily)
            if (score >= 15) {
                imagesWithScores.push({
                    image: {
                        url: info.url,
                        thumbnailUrl: info.thumburl || info.url,
                        title: info.extmetadata?.ObjectName?.value || page.title.replace('File:', '').replace(/_/g, ' '),
                        sourceUrl: info.descriptionurl,
                        width: info.width,
                        height: info.height,
                    },
                    score
                })
            }
        }
        
        // Sort by score descending
        imagesWithScores.sort((a, b) => b.score - a.score)
        const images = imagesWithScores.map(i => i.image)

        if (images.length === 0) {
            commonsCache.set(cacheKey, null)
            return null
        }

        // Return top 5
        const topImages = images.slice(0, 5)
        commonsCache.set(cacheKey, topImages)
        return topImages
    } catch (err) {
        console.error('[MUSE Commons] Search failed for', museumName, ':', (err as Error).message)
        commonsCache.set(cacheKey, null)
        return null
    }
}
