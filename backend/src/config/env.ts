import dotenv from 'dotenv'
dotenv.config()

function required(key: string): string {
    const val = process.env[key]
    if (!val || val.startsWith('your-') || val === 'placeholder') {
        console.warn(`[MUSE] ⚠️  ${key} not configured — related features will be disabled`)
        return ''
    }
    return val
}

function optional(key: string, fallback: string): string {
    return process.env[key] ?? fallback
}

function loadGeminiKeys(): string[] {
    const keys = new Set<string>()
    // Prefer explicitly numbered keys first
    for (let i = 1; i <= 10; i++) {
        const val = process.env[`GEMINI_API_KEY_${i}`]
        if (val && !val.startsWith('your-') && val !== 'placeholder') {
            keys.add(val.trim())
        }
    }
    // Fallback or additional key
    const legacyKey = process.env['GOOGLE_GEMINI_API_KEY'] || process.env['GEMINI_API_KEY']
    if (legacyKey && !legacyKey.startsWith('your-') && legacyKey !== 'placeholder') {
        keys.add(legacyKey.trim())
    }
    
    return Array.from(keys)
}

export const env = {
    port: parseInt(optional('PORT', '3000'), 10),
    nodeEnv: optional('NODE_ENV', 'development'),
    isDev: optional('NODE_ENV', 'development') === 'development',

    supabaseUrl: required('SUPABASE_URL'),
    supabaseServiceRoleKey: required('SUPABASE_SERVICE_ROLE_KEY'),

    // Google APIs — ONLY used for Routes API now.
    // Google Places and Geocoding have been replaced by OSM/Nominatim.
    googleMapsApiKey: required('GOOGLE_MAPS_API_KEY'),
    
    // Gemini API Key Pool (Replaces single key)
    geminiKeys: loadGeminiKeys(),
    geminiModel: optional('GEMINI_MODEL', 'gemini-3.5-flash'),
    // Keep for backward compatibility where needed, but mostly use geminiKeys
    googleGeminiApiKey: process.env['GOOGLE_GEMINI_API_KEY'] || process.env['GEMINI_API_KEY'] || '',

    // Geoapify Places API — Primary Museum Discovery (Optional key, falls back to Overpass if missing)
    geoapifyApiKey: optional('GEOAPIFY_API_KEY', '').trim().replace(/^your-.*$/, ''),

    // OSM / Overpass — no API key required
    overpassApiUrl: optional('OVERPASS_API_URL', 'https://overpass-api.de/api/interpreter'),
    nominatimBaseUrl: optional('NOMINATIM_BASE_URL', 'https://nominatim.openstreetmap.org'),

    frontendUrl: optional('FRONTEND_URL', 'http://localhost:5173'),

    razorpayKeyId: optional('RAZORPAY_KEY_ID', ''),
    razorpayKeySecret: optional('RAZORPAY_KEY_SECRET', ''),
    razorpayWebhookSecret: optional('RAZORPAY_WEBHOOK_SECRET', ''),
    razorpayMode: optional('RAZORPAY_MODE', 'test'),
} as const
