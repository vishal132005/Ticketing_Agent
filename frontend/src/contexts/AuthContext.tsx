import React, { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { supabase } from '@/lib/supabase'
import type { UserProfile, AppLanguage } from '@/types'
import type { Session, User } from '@supabase/supabase-js'
import { getOAuthRedirectUrl, storeReturnToPath, consumeReturnToPath } from '@/utils/authRedirect'
import i18n from '@/i18n'

// ─── Context Types ─────────────────────────────────────
interface AuthContextValue {
    user: User | null
    profile: UserProfile | null
    session: Session | null
    isLoading: boolean
    // Auth actions
    signIn: (email: string, password: string) => Promise<void>
    signUp: (email: string, password: string, fullName: string) => Promise<void>
    signInWithGoogle: () => Promise<void>
    signOut: () => Promise<void>
    updateProfile: (data: Partial<Pick<UserProfile, 'fullName' | 'avatarUrl' | 'preferredLanguage'>>) => Promise<void>
    // Modal control — lets any component open the auth dialog
    isAuthModalOpen: boolean
    openAuthModal: (returnTo?: string) => void
    closeAuthModal: () => void
    authReturnTo: string | null
}

const AuthContext = createContext<AuthContextValue | null>(null)

// ─── Friendly error mapper ──────────────────────────────
function mapAuthError(error: { message?: string; code?: string } | null): string {
    if (!error) return 'An unexpected error occurred.'
    const msg = error.message?.toLowerCase() ?? ''
    if (msg.includes('invalid login') || msg.includes('invalid credentials') || msg.includes('email not confirmed') && !msg.includes('invalid'))
        return 'Email or password is incorrect.'
    if (msg.includes('email already') || msg.includes('user already registered') || msg.includes('already exists'))
        return 'An account already exists with this email.'
    if (msg.includes('password') && msg.includes('6'))
        return 'Password must be at least 6 characters.'
    if (msg.includes('network') || msg.includes('fetch'))
        return "We couldn't reach MUSE right now. Please check your connection."
    if (msg.includes('oauth') || msg.includes('provider') || msg.includes('unsupported provider'))
        return 'Google sign-in could not be started. Please check the Google sign-in configuration.'
    if (msg.includes('rate limit') || msg.includes('too many'))
        return 'Too many attempts. Please wait a moment and try again.'
    return error.message || 'An unexpected error occurred.'
}

// ─── Provider ──────────────────────────────────────────
export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [user, setUser] = useState<User | null>(null)
    const [profile, setProfile] = useState<UserProfile | null>(null)
    const [session, setSession] = useState<Session | null>(null)
    const [isLoading, setIsLoading] = useState(true)

    // Modal state
    const [isAuthModalOpen, setIsAuthModalOpen] = useState(false)
    const [authReturnTo, setAuthReturnTo] = useState<string | null>(null)

    // ── Fetch profile from Supabase ──
    const fetchProfile = useCallback(async (userId: string) => {
        try {
            const { data } = await supabase
                .from('profiles')
                .select('*')
                .eq('id', userId)
                .single()
            if (data) {
                setProfile({
                    id: data.id,
                    email: data.email,
                    fullName: data.full_name ?? undefined,
                    avatarUrl: data.avatar_url ?? undefined,
                    preferredLanguage: (data.preferred_language as AppLanguage) ?? 'en',
                })
                const lang = data.preferred_language as AppLanguage
                if (lang) {
                    localStorage.setItem('muse_language', lang)
                    if (i18n.language !== lang) {
                        i18n.changeLanguage(lang)
                    }
                }
            }
        } catch (err) {
            console.warn('[MUSE] Could not fetch profile:', err)
        }
    }, [])

    // ── Sync Google profile data after OAuth ──
    const syncOAuthProfile = useCallback(async (authUser: User) => {
        const meta = authUser.user_metadata
        if (!meta) return

        const fullName = (meta['full_name'] || meta['name']) as string | undefined
        const avatarUrl = (meta['avatar_url'] || meta['picture']) as string | undefined
        if (!fullName && !avatarUrl) return

        try {
            await supabase
                .from('profiles')
                .update({
                    full_name: fullName,
                    avatar_url: avatarUrl,
                    updated_at: new Date().toISOString(),
                })
                .eq('id', authUser.id)
                .is('full_name', null) // Only set if not already populated
        } catch (err) {
            console.warn('[MUSE] Profile sync warning:', err)
        }
    }, [])

    // ── Auth state listener ──────────────────────────────
    useEffect(() => {
        // Initial session load
        supabase.auth.getSession().then(({ data: { session: s } }) => {
            setSession(s)
            setUser(s?.user ?? null)
            if (s?.user) {
                fetchProfile(s.user.id).finally(() => setIsLoading(false))
            } else {
                setIsLoading(false)
            }
        })

        // Real-time auth state changes
        const { data: { subscription } } = supabase.auth.onAuthStateChange(
            async (event, newSession) => {
                setSession(newSession)
                setUser(newSession?.user ?? null)

                if (newSession?.user) {
                    await fetchProfile(newSession.user.id)

                    // After Google OAuth, sync name/avatar from provider metadata
                    if (event === 'SIGNED_IN') {
                        await syncOAuthProfile(newSession.user)
                        setIsAuthModalOpen(false)

                        // Restore return-to path if user came from OAuth redirect
                        const returnPath = consumeReturnToPath()
                        if (returnPath && returnPath !== '/' && window.location.pathname !== returnPath) {
                            window.history.replaceState(null, '', returnPath)
                        }
                    }
                } else {
                    setProfile(null)
                }

                setIsLoading(false)
            }
        )

        return () => subscription.unsubscribe()
    }, [fetchProfile, syncOAuthProfile])

    // ── Auth actions ─────────────────────────────────────

    async function signIn(email: string, password: string) {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw new Error(mapAuthError(error))
    }

    async function signUp(email: string, password: string, fullName: string) {
        const { error } = await supabase.auth.signUp({
            email,
            password,
            options: {
                data: { full_name: fullName },
            },
        })
        if (error) throw new Error(mapAuthError(error))
    }

    async function signInWithGoogle() {
        const redirectUrl = getOAuthRedirectUrl()
        // Save current safe path for post-OAuth restoration
        storeReturnToPath(window.location.pathname + window.location.search)

        const { data, error } = await supabase.auth.signInWithOAuth({
            provider: 'google',
            options: {
                redirectTo: redirectUrl,
            },
        })

        if (error) {
            console.error('[MUSE] Google OAuth error:', error)
            throw new Error('Google sign-in could not be started. Please check the Google sign-in configuration.')
        }

        if (data?.url) {
            window.location.href = data.url
        }
    }

    async function signOut() {
        await supabase.auth.signOut()
        consumeReturnToPath()
    }

    async function updateProfile(data: Partial<Pick<UserProfile, 'fullName' | 'avatarUrl' | 'preferredLanguage'>>) {
        if (!user) return
        const updates: Record<string, unknown> = { updated_at: new Date().toISOString() }
        if (data.fullName !== undefined) updates['full_name'] = data.fullName
        if (data.avatarUrl !== undefined) updates['avatar_url'] = data.avatarUrl
        if (data.preferredLanguage !== undefined) updates['preferred_language'] = data.preferredLanguage

        const { error } = await supabase.from('profiles').update(updates).eq('id', user.id)
        if (error) throw new Error('Failed to update profile. Please try again.')
        await fetchProfile(user.id)
    }

    // ── Modal control ─────────────────────────────────────

    const openAuthModal = useCallback((returnTo?: string) => {
        setAuthReturnTo(returnTo ?? null)
        setIsAuthModalOpen(true)
    }, [])

    const closeAuthModal = useCallback(() => {
        setIsAuthModalOpen(false)
        setAuthReturnTo(null)
    }, [])

    return (
        <AuthContext.Provider value={{
            user,
            profile,
            session,
            isLoading,
            signIn,
            signUp,
            signInWithGoogle,
            signOut,
            updateProfile,
            isAuthModalOpen,
            openAuthModal,
            closeAuthModal,
            authReturnTo,
        }}>
            {children}
        </AuthContext.Provider>
    )
}

export function useAuth() {
    const ctx = useContext(AuthContext)
    if (!ctx) throw new Error('useAuth must be used within AuthProvider')
    return ctx
}
