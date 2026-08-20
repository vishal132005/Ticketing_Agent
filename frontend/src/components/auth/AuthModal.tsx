import { useState, useEffect, useRef, useId } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X, Eye, EyeOff, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'

// ─── Google G logo SVG ─────────────────────────────────
function GoogleIcon() {
    return (
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
            <path d="M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615Z" fill="#4285F4" />
            <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18Z" fill="#34A853" />
            <path d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332Z" fill="#FBBC05" />
            <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58Z" fill="#EA4335" />
        </svg>
    )
}

type AuthView = 'signin' | 'signup'

function FieldError({ message }: { message?: string }) {
    if (!message) return null
    return (
        <p className="text-[11px] text-red-600 mt-1 flex items-center gap-1">
            <AlertCircle size={11} className="flex-shrink-0" />
            {message}
        </p>
    )
}

interface AuthModalProps {
    isOpen: boolean
    onClose: () => void
}

export default function AuthModal({ isOpen, onClose }: AuthModalProps) {
    const { signIn, signUp, signInWithGoogle } = useAuth()

    const [view, setView] = useState<AuthView>('signin')
    const [isGoogleLoading, setIsGoogleLoading] = useState(false)
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [globalError, setGlobalError] = useState<string | null>(null)
    const [successMessage, setSuccessMessage] = useState<string | null>(null)
    const [showPassword, setShowPassword] = useState(false)
    const [showConfirmPassword, setShowConfirmPassword] = useState(false)

    // Form state
    const [fullName, setFullName] = useState('')
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [confirmPassword, setConfirmPassword] = useState('')

    // Field-level errors
    const [errors, setErrors] = useState<Record<string, string>>({})

    const emailId = useId()
    const passwordId = useId()
    const fullNameId = useId()
    const confirmPasswordId = useId()
    const firstFocusRef = useRef<HTMLButtonElement>(null)
    const modalRef = useRef<HTMLDivElement>(null)

    // Reset state when modal opens/closes or view changes
    useEffect(() => {
        if (isOpen) {
            setGlobalError(null)
            setSuccessMessage(null)
            setErrors({})
            // Focus Google button on open
            setTimeout(() => firstFocusRef.current?.focus(), 50)
        } else {
            // Small delay so the close animation can play
            setTimeout(() => {
                setView('signin')
                setFullName('')
                setEmail('')
                setPassword('')
                setConfirmPassword('')
                setGlobalError(null)
                setSuccessMessage(null)
                setErrors({})
                setShowPassword(false)
                setShowConfirmPassword(false)
            }, 300)
        }
    }, [isOpen])

    useEffect(() => {
        setGlobalError(null)
        setSuccessMessage(null)
        setErrors({})
    }, [view])

    // ── Keyboard trap ──────────────────────────────────
    useEffect(() => {
        if (!isOpen) return

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                onClose()
                return
            }
            // Focus trap
            if (e.key === 'Tab' && modalRef.current) {
                const focusable = modalRef.current.querySelectorAll<HTMLElement>(
                    'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
                )
                const first = focusable[0]
                const last = focusable[focusable.length - 1]
                if (e.shiftKey && document.activeElement === first) {
                    e.preventDefault()
                    last?.focus()
                } else if (!e.shiftKey && document.activeElement === last) {
                    e.preventDefault()
                    first?.focus()
                }
            }
        }

        document.addEventListener('keydown', handleKeyDown)
        return () => document.removeEventListener('keydown', handleKeyDown)
    }, [isOpen, onClose])

    // ── Validation ──────────────────────────────────────
    function validate(): boolean {
        const newErrors: Record<string, string> = {}

        if (!email.trim()) newErrors['email'] = 'Email is required.'
        else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) newErrors['email'] = 'Please enter a valid email address.'

        if (!password) newErrors['password'] = 'Password is required.'
        else if (password.length < 6) newErrors['password'] = 'Password must be at least 6 characters.'

        if (view === 'signup') {
            if (!fullName.trim()) newErrors['fullName'] = 'Full name is required.'
            if (!confirmPassword) newErrors['confirmPassword'] = 'Please confirm your password.'
            else if (password !== confirmPassword) newErrors['confirmPassword'] = 'Passwords do not match.'
        }

        setErrors(newErrors)
        return Object.keys(newErrors).length === 0
    }

    // ── Google Sign In ──────────────────────────────────
    const handleGoogle = async () => {
        setIsGoogleLoading(true)
        setGlobalError(null)
        try {
            await signInWithGoogle()
            // Page will redirect to Google — no further UI update needed
        } catch (err) {
            setGlobalError((err as Error).message)
            setIsGoogleLoading(false)
        }
    }

    // ── Email/Password Submit ───────────────────────────
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!validate()) return

        setIsSubmitting(true)
        setGlobalError(null)
        setSuccessMessage(null)

        try {
            if (view === 'signin') {
                await signIn(email.trim(), password)
                // onAuthStateChange will fire and close the modal via AuthContext
                onClose()
            } else {
                await signUp(email.trim(), password, fullName.trim())
                // Supabase may require email confirmation depending on project settings
                setSuccessMessage(
                    'Account created! Check your inbox for a confirmation email, then sign in.'
                )
                setView('signin')
            }
        } catch (err) {
            setGlobalError((err as Error).message)
        } finally {
            setIsSubmitting(false)
        }
    }

    const isLoading = isSubmitting || isGoogleLoading
    const isSignUp = view === 'signup'

    return (
        <AnimatePresence>
            {isOpen && (
                <>
                    {/* Backdrop */}
                    <motion.div
                        key="backdrop"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm"
                        onClick={onClose}
                        aria-hidden="true"
                    />

                    {/* Dialog */}
                    <motion.div
                        key="dialog"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="auth-modal-title"
                        ref={modalRef}
                        initial={{ opacity: 0, scale: 0.95, y: 16 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: 8 }}
                        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                        className="fixed z-[101] inset-0 flex items-center justify-center p-4 pointer-events-none"
                    >
                        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm pointer-events-auto overflow-hidden">
                            {/* Header */}
                            <div className="relative px-8 pt-8 pb-6 text-center border-b border-museum-border">
                                <button
                                    type="button"
                                    onClick={onClose}
                                    aria-label="Close sign-in dialog"
                                    className="absolute top-4 right-4 p-1.5 rounded-lg text-stone hover:text-charcoal hover:bg-museum-bg transition-colors"
                                >
                                    <X size={18} />
                                </button>

                                <div className="w-10 h-10 rounded-xl bg-charcoal flex items-center justify-center mx-auto mb-4">
                                    <span className="text-white text-base font-serif font-light">M</span>
                                </div>

                                <h2
                                    id="auth-modal-title"
                                    className="font-serif text-2xl font-medium text-charcoal mb-1"
                                >
                                    {isSignUp ? 'Create Account' : 'Welcome to MUSE'}
                                </h2>
                                <p className="text-stone text-xs">
                                    {isSignUp
                                        ? 'Join MUSE to save trips and book tickets'
                                        : 'Your AI museum concierge'}
                                </p>
                            </div>

                            {/* Body */}
                            <div className="px-8 py-6 space-y-4">
                                {/* Success Message */}
                                <AnimatePresence>
                                    {successMessage && (
                                        <motion.div
                                            initial={{ opacity: 0, height: 0 }}
                                            animate={{ opacity: 1, height: 'auto' }}
                                            className="flex items-start gap-2.5 bg-green-50 border border-green-200 rounded-xl p-3.5 text-xs text-green-800"
                                        >
                                            <CheckCircle2 size={14} className="text-green-600 flex-shrink-0 mt-0.5" />
                                            <span>{successMessage}</span>
                                        </motion.div>
                                    )}
                                </AnimatePresence>

                                {/* Global Error */}
                                <AnimatePresence>
                                    {globalError && (
                                        <motion.div
                                            initial={{ opacity: 0, height: 0 }}
                                            animate={{ opacity: 1, height: 'auto' }}
                                            exit={{ opacity: 0, height: 0 }}
                                            className="flex items-start gap-2.5 bg-red-50 border border-red-200 rounded-xl p-3.5 text-xs text-red-800"
                                        >
                                            <AlertCircle size={14} className="text-red-600 flex-shrink-0 mt-0.5" />
                                            <span>{globalError}</span>
                                        </motion.div>
                                    )}
                                </AnimatePresence>

                                {/* Google Button */}
                                <button
                                    ref={firstFocusRef}
                                    type="button"
                                    onClick={handleGoogle}
                                    disabled={isLoading}
                                    className="w-full flex items-center justify-center gap-3 px-4 py-3 rounded-xl border-2 border-museum-border bg-white text-sm font-medium text-charcoal hover:bg-museum-bg hover:border-charcoal/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-gold"
                                >
                                    {isGoogleLoading ? (
                                        <Loader2 size={18} className="animate-spin text-stone" />
                                    ) : (
                                        <GoogleIcon />
                                    )}
                                    <span>Continue with Google</span>
                                </button>

                                {/* Divider */}
                                <div className="flex items-center gap-3">
                                    <div className="flex-1 h-px bg-museum-border" />
                                    <span className="text-[11px] text-stone font-medium">or</span>
                                    <div className="flex-1 h-px bg-museum-border" />
                                </div>

                                {/* Form */}
                                <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
                                    {/* Full Name — signup only */}
                                    <AnimatePresence initial={false}>
                                        {isSignUp && (
                                            <motion.div
                                                key="full-name"
                                                initial={{ opacity: 0, height: 0, marginBottom: 0 }}
                                                animate={{ opacity: 1, height: 'auto', marginBottom: 0 }}
                                                exit={{ opacity: 0, height: 0 }}
                                                transition={{ duration: 0.2 }}
                                            >
                                                <label htmlFor={fullNameId} className="block text-xs font-medium text-charcoal-700 mb-1.5">
                                                    Full Name
                                                </label>
                                                <input
                                                    id={fullNameId}
                                                    type="text"
                                                    autoComplete="name"
                                                    value={fullName}
                                                    onChange={e => setFullName(e.target.value)}
                                                    placeholder="Priya Sharma"
                                                    disabled={isLoading}
                                                    aria-invalid={!!errors['fullName']}
                                                    aria-describedby={errors['fullName'] ? `${fullNameId}-error` : undefined}
                                                    className={`w-full px-3.5 py-2.5 text-sm rounded-xl border bg-museum-bg placeholder:text-stone/60 text-charcoal outline-none transition-all focus:bg-white disabled:opacity-50
                                                        ${errors['fullName'] ? 'border-red-400 focus:border-red-500' : 'border-museum-border focus:border-gold/60'}`}
                                                />
                                                <FieldError message={errors['fullName']} />
                                            </motion.div>
                                        )}
                                    </AnimatePresence>

                                    {/* Email */}
                                    <div>
                                        <label htmlFor={emailId} className="block text-xs font-medium text-charcoal-700 mb-1.5">
                                            Email
                                        </label>
                                        <input
                                            id={emailId}
                                            type="email"
                                            autoComplete="email"
                                            value={email}
                                            onChange={e => setEmail(e.target.value)}
                                            placeholder="you@example.com"
                                            disabled={isLoading}
                                            aria-invalid={!!errors['email']}
                                            aria-describedby={errors['email'] ? `${emailId}-error` : undefined}
                                            className={`w-full px-3.5 py-2.5 text-sm rounded-xl border bg-museum-bg placeholder:text-stone/60 text-charcoal outline-none transition-all focus:bg-white disabled:opacity-50
                                                ${errors['email'] ? 'border-red-400 focus:border-red-500' : 'border-museum-border focus:border-gold/60'}`}
                                        />
                                        <FieldError message={errors['email']} />
                                    </div>

                                    {/* Password */}
                                    <div>
                                        <div className="flex items-center justify-between mb-1.5">
                                            <label htmlFor={passwordId} className="text-xs font-medium text-charcoal-700">
                                                Password
                                            </label>
                                            {!isSignUp && (
                                                <button
                                                    type="button"
                                                    className="text-[11px] text-gold hover:text-gold-dark transition-colors"
                                                    tabIndex={0}
                                                    onClick={() => {
                                                        // Trigger Supabase password reset email
                                                        if (!email.trim()) {
                                                            setErrors(prev => ({ ...prev, email: 'Enter your email above to reset your password.' }))
                                                            return
                                                        }
                                                        supabaseResetPassword(email.trim())
                                                            .then(() => setSuccessMessage(`Password reset email sent to ${email}`))
                                                            .catch(() => setGlobalError('Failed to send reset email. Please try again.'))
                                                    }}
                                                >
                                                    Forgot password?
                                                </button>
                                            )}
                                        </div>
                                        <div className="relative">
                                            <input
                                                id={passwordId}
                                                type={showPassword ? 'text' : 'password'}
                                                autoComplete={isSignUp ? 'new-password' : 'current-password'}
                                                value={password}
                                                onChange={e => setPassword(e.target.value)}
                                                placeholder="••••••••"
                                                disabled={isLoading}
                                                aria-invalid={!!errors['password']}
                                                aria-describedby={errors['password'] ? `${passwordId}-error` : undefined}
                                                className={`w-full pl-3.5 pr-10 py-2.5 text-sm rounded-xl border bg-museum-bg placeholder:text-stone/60 text-charcoal outline-none transition-all focus:bg-white disabled:opacity-50
                                                    ${errors['password'] ? 'border-red-400 focus:border-red-500' : 'border-museum-border focus:border-gold/60'}`}
                                            />
                                            <button
                                                type="button"
                                                tabIndex={-1}
                                                onClick={() => setShowPassword(v => !v)}
                                                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone hover:text-charcoal transition-colors"
                                                aria-label={showPassword ? 'Hide password' : 'Show password'}
                                            >
                                                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                                            </button>
                                        </div>
                                        <FieldError message={errors['password']} />
                                    </div>

                                    {/* Confirm Password — signup only */}
                                    <AnimatePresence initial={false}>
                                        {isSignUp && (
                                            <motion.div
                                                key="confirm-password"
                                                initial={{ opacity: 0, height: 0 }}
                                                animate={{ opacity: 1, height: 'auto' }}
                                                exit={{ opacity: 0, height: 0 }}
                                                transition={{ duration: 0.2 }}
                                            >
                                                <label htmlFor={confirmPasswordId} className="block text-xs font-medium text-charcoal-700 mb-1.5">
                                                    Confirm Password
                                                </label>
                                                <div className="relative">
                                                    <input
                                                        id={confirmPasswordId}
                                                        type={showConfirmPassword ? 'text' : 'password'}
                                                        autoComplete="new-password"
                                                        value={confirmPassword}
                                                        onChange={e => setConfirmPassword(e.target.value)}
                                                        placeholder="••••••••"
                                                        disabled={isLoading}
                                                        aria-invalid={!!errors['confirmPassword']}
                                                        className={`w-full pl-3.5 pr-10 py-2.5 text-sm rounded-xl border bg-museum-bg placeholder:text-stone/60 text-charcoal outline-none transition-all focus:bg-white disabled:opacity-50
                                                            ${errors['confirmPassword'] ? 'border-red-400 focus:border-red-500' : 'border-museum-border focus:border-gold/60'}`}
                                                    />
                                                    <button
                                                        type="button"
                                                        tabIndex={-1}
                                                        onClick={() => setShowConfirmPassword(v => !v)}
                                                        className="absolute right-3 top-1/2 -translate-y-1/2 text-stone hover:text-charcoal transition-colors"
                                                        aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                                                    >
                                                        {showConfirmPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                                                    </button>
                                                </div>
                                                <FieldError message={errors['confirmPassword']} />
                                            </motion.div>
                                        )}
                                    </AnimatePresence>

                                    {/* Submit Button */}
                                    <button
                                        type="submit"
                                        disabled={isLoading}
                                        className="w-full py-3 px-4 rounded-xl bg-charcoal text-ivory text-sm font-medium tracking-wide hover:bg-charcoal-800 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 mt-1"
                                    >
                                        {isSubmitting && <Loader2 size={15} className="animate-spin" />}
                                        {isSignUp ? 'Create Account' : 'Sign In'}
                                    </button>
                                </form>

                                {/* Toggle view */}
                                <p className="text-center text-xs text-stone pt-1">
                                    {isSignUp ? 'Already have an account?' : "Don't have an account?"}{' '}
                                    <button
                                        type="button"
                                        onClick={() => setView(isSignUp ? 'signin' : 'signup')}
                                        className="text-gold font-medium hover:text-gold-dark transition-colors"
                                    >
                                        {isSignUp ? 'Sign In' : 'Create account'}
                                    </button>
                                </p>
                            </div>
                        </div>
                    </motion.div>
                </>
            )}
        </AnimatePresence>
    )
}

// ─── Helper — outside component to avoid re-import issues ──
async function supabaseResetPassword(email: string): Promise<void> {
    const { supabase: sb } = await import('@/lib/supabase')
    const { error } = await sb.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
    })
    if (error) throw error
}
