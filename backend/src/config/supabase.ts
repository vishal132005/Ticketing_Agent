import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { env } from './env'

// Lazy-initialized — won't fail startup if Supabase is not yet configured
let _client: SupabaseClient | null = null

function getClient(): SupabaseClient {
    if (_client) return _client

    if (!env.supabaseUrl || !env.supabaseServiceRoleKey) {
        throw new Error(
            '[MUSE] Supabase is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your .env file'
        )
    }

    _client = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
        auth: {
            autoRefreshToken: false,
            persistSession: false,
        },
    })

    return _client
}

// Proxy: any property access transparently triggers lazy init
const supabase = new Proxy({} as SupabaseClient, {
    get(_target, prop) {
        return getClient()[prop as keyof SupabaseClient]
    },
})

export { supabase }
export default supabase
