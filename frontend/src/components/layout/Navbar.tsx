import React, { useRef, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { motion, AnimatePresence } from 'framer-motion'
import { Menu, X, Globe, ChevronDown, LogOut, Ticket, BookOpen, User } from 'lucide-react'
import { useGSAP } from '@gsap/react'
import { gsap, ScrollTrigger } from '@/animations/gsap'
import { useAuth } from '@/contexts/AuthContext'
import { drawer, staggerItem } from '@/animations/variants'
import { SUPPORTED_LANGUAGES, type LanguageDef } from '@/lib/languages'
import type { AppLanguage } from '@/types'

const NAV_LINKS = [
    { to: '/explore', key: 'nav.explore' },
    { to: '/nearby', key: 'nav.nearby' },
    { to: '/plan', key: 'nav.plan' },
    { to: '/chat', key: 'nav.chat' },
    { to: '/admin', key: 'Admin' },
]

// ─── User Avatar ───────────────────────────────────────
function UserAvatar({ avatarUrl, name, size = 32 }: { avatarUrl?: string; name?: string; size?: number }) {
    const initials = name
        ? name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)
        : '?'

    if (avatarUrl) {
        return (
            <img
                src={avatarUrl}
                alt={name ?? 'Profile'}
                width={size}
                height={size}
                className="rounded-full object-cover flex-shrink-0"
                style={{ width: size, height: size }}
                onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }}
            />
        )
    }

    return (
        <div
            className="rounded-full bg-charcoal text-ivory flex items-center justify-center flex-shrink-0 text-[11px] font-semibold"
            style={{ width: size, height: size }}
            aria-hidden="true"
        >
            {initials}
        </div>
    )
}

export default function Navbar() {
    const { t, i18n } = useTranslation()
    const location = useLocation()
    const { user, profile, signOut, openAuthModal, updateProfile } = useAuth()

    const navRef = useRef<HTMLElement>(null)
    const [mobileOpen, setMobileOpen] = useState(false)
    const [langOpen, setLangOpen] = useState(false)
    const [userMenuOpen, setUserMenuOpen] = useState(false)
    const [isScrolled, setIsScrolled] = useState(false)

    const userMenuRef = useRef<HTMLDivElement>(null)
    const isHeroPage = location.pathname === '/'

    // Scroll-based navbar opacity
    useGSAP(() => {
        if (!navRef.current) return
        const ctx = gsap.context(() => {
            ScrollTrigger.create({
                start: 'top -60',
                onEnter: () => setIsScrolled(true),
                onLeaveBack: () => setIsScrolled(false),
            })
        }, navRef)
        return () => ctx.revert()
    }, [])

    // Close user menu when clicking outside
    useEffect(() => {
        if (!userMenuOpen) return
        const handleClick = (e: MouseEvent) => {
            if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
                setUserMenuOpen(false)
            }
        }
        document.addEventListener('mousedown', handleClick)
        return () => document.removeEventListener('mousedown', handleClick)
    }, [userMenuOpen])

    // Close menus on route change
    useEffect(() => {
        setMobileOpen(false)
        setUserMenuOpen(false)
        setLangOpen(false)
    }, [location.pathname])

    const changeLanguage = async (lang: AppLanguage) => {
        i18n.changeLanguage(lang)
        localStorage.setItem('muse_language', lang)
        if (user) {
            await updateProfile({ preferredLanguage: lang })
        }
        setLangOpen(false)
    }

    const handleSignOut = async () => {
        setUserMenuOpen(false)
        setMobileOpen(false)
        await signOut()
    }

    const currentLang = SUPPORTED_LANGUAGES.find(l => l.code === i18n.language) || SUPPORTED_LANGUAGES[0]

    const navClasses = [
        'fixed top-0 left-0 right-0 z-50 transition-all duration-500',
        isScrolled || !isHeroPage
            ? 'bg-white/95 backdrop-blur-md border-b border-museum-border shadow-nav'
            : 'bg-transparent',
    ].join(' ')

    const textClasses = isScrolled || !isHeroPage ? 'text-charcoal' : 'text-white'
    const logoClasses = isScrolled || !isHeroPage ? 'text-charcoal' : 'text-white'

    const displayName = profile?.fullName?.split(' ')[0] || user?.email?.split('@')[0] || 'Account'

    return (
        <>
            <nav ref={navRef} className={navClasses} aria-label="Main navigation">
                <div className="section-container">
                    <div className="flex items-center justify-between h-16 lg:h-18">
                        {/* Logo */}
                        <Link
                            to="/"
                            className={`font-serif text-2xl font-light tracking-[0.15em] uppercase ${logoClasses} transition-colors duration-300`}
                            aria-label="MUSE Home"
                        >
                            MUSE
                        </Link>

                        {/* Desktop nav links */}
                        <div className="hidden lg:flex items-center gap-1">
                            {NAV_LINKS.map(link => (
                                <Link
                                    key={link.to}
                                    to={link.to}
                                    className={`px-4 py-2 text-sm font-medium rounded-full transition-all duration-200
                    ${textClasses}
                    ${location.pathname === link.to
                                            ? 'bg-charcoal/10'
                                            : 'hover:bg-charcoal/8'
                                        }`}
                                >
                                    {t(link.key)}
                                </Link>
                            ))}
                        </div>

                        {/* Right actions */}
                        <div className="hidden lg:flex items-center gap-3">
                            {/* Language selector */}
                            <div className="relative">
                                <button
                                    onClick={() => setLangOpen(v => !v)}
                                    className={`flex items-center gap-1.5 px-3 py-2 text-sm rounded-full transition-all
                    ${textClasses} hover:bg-charcoal/8`}
                                    aria-label="Select language"
                                    aria-expanded={langOpen}
                                    aria-haspopup="listbox"
                                >
                                    <Globe size={15} />
                                    <span className="font-medium">{currentLang.nativeName}</span>
                                    <ChevronDown size={13} className={`transition-transform ${langOpen ? 'rotate-180' : ''}`} />
                                </button>

                                <AnimatePresence>
                                    {langOpen && (
                                        <motion.div
                                            initial={{ opacity: 0, y: 8, scale: 0.97 }}
                                            animate={{ opacity: 1, y: 0, scale: 1 }}
                                            exit={{ opacity: 0, y: 4, scale: 0.97 }}
                                            transition={{ duration: 0.2 }}
                                            role="listbox"
                                            aria-label="Select language"
                                            className="absolute right-0 top-full mt-2 w-44 bg-white rounded-xl border border-museum-border shadow-modal py-1 z-60"
                                        >
                                            <div className="px-3 py-1.5 text-xs font-semibold text-stone uppercase tracking-wider">India</div>
                                            {SUPPORTED_LANGUAGES.filter(l => l.region === 'INDIA').map(lang => (
                                                <button
                                                    key={lang.code}
                                                    onClick={() => changeLanguage(lang.code as AppLanguage)}
                                                    role="option"
                                                    aria-selected={i18n.language === lang.code}
                                                    className={`w-full text-left px-4 py-2 text-sm transition-colors
                            ${i18n.language === lang.code
                                                            ? 'text-gold font-medium bg-ivory'
                                                            : 'text-charcoal hover:bg-museum-bg'
                                                        }`}
                                                >
                                                    <span className="font-medium">{lang.nativeName}</span>
                                                    <span className="text-stone ml-2 text-xs">{lang.englishName}</span>
                                                </button>
                                            ))}
                                            
                                            <div className="h-px bg-museum-border my-1 mx-3" />
                                            
                                            <div className="px-3 py-1.5 text-xs font-semibold text-stone uppercase tracking-wider">Global</div>
                                            {SUPPORTED_LANGUAGES.filter(l => l.region === 'GLOBAL').map(lang => (
                                                <button
                                                    key={lang.code}
                                                    onClick={() => changeLanguage(lang.code as AppLanguage)}
                                                    role="option"
                                                    aria-selected={i18n.language === lang.code}
                                                    className={`w-full text-left px-4 py-2 text-sm transition-colors
                            ${i18n.language === lang.code
                                                            ? 'text-gold font-medium bg-ivory'
                                                            : 'text-charcoal hover:bg-museum-bg'
                                                        }`}
                                                >
                                                    <span className="font-medium">{lang.nativeName}</span>
                                                    <span className="text-stone ml-2 text-xs">{lang.englishName}</span>
                                                </button>
                                            ))}
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            </div>

                            {/* Auth — User menu or Sign In */}
                            {user ? (
                                <div className="relative" ref={userMenuRef}>
                                    <button
                                        onClick={() => setUserMenuOpen(v => !v)}
                                        className={`flex items-center gap-2 px-2 py-1.5 rounded-full transition-all hover:bg-charcoal/8 ${textClasses}`}
                                        aria-label="Account menu"
                                        aria-expanded={userMenuOpen}
                                        aria-haspopup="menu"
                                    >
                                        <UserAvatar
                                            avatarUrl={profile?.avatarUrl}
                                            name={profile?.fullName || displayName}
                                            size={28}
                                        />
                                        <span className="text-sm font-medium max-w-[80px] truncate">{displayName}</span>
                                        <ChevronDown
                                            size={13}
                                            className={`transition-transform flex-shrink-0 ${userMenuOpen ? 'rotate-180' : ''}`}
                                        />
                                    </button>

                                    <AnimatePresence>
                                        {userMenuOpen && (
                                            <motion.div
                                                initial={{ opacity: 0, y: 8, scale: 0.97 }}
                                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                                exit={{ opacity: 0, y: 4, scale: 0.97 }}
                                                transition={{ duration: 0.2 }}
                                                role="menu"
                                                className="absolute right-0 top-full mt-2 w-52 bg-white rounded-xl border border-museum-border shadow-modal py-1.5 z-60"
                                            >
                                                {/* Profile header */}
                                                <div className="px-4 py-3 border-b border-museum-border">
                                                    <p className="text-sm font-medium text-charcoal truncate">
                                                        {profile?.fullName || displayName}
                                                    </p>
                                                    <p className="text-[11px] text-stone truncate mt-0.5">
                                                        {user.email}
                                                    </p>
                                                </div>

                                                <div className="py-1">
                                                    <Link
                                                        to="/profile"
                                                        role="menuitem"
                                                        onClick={() => setUserMenuOpen(false)}
                                                        className="flex items-center gap-3 px-4 py-2.5 text-sm text-charcoal hover:bg-museum-bg transition-colors"
                                                    >
                                                        <User size={14} className="text-stone flex-shrink-0" />
                                                        Profile
                                                    </Link>
                                                    <Link
                                                        to="/bookings"
                                                        role="menuitem"
                                                        onClick={() => setUserMenuOpen(false)}
                                                        className="flex items-center gap-3 px-4 py-2.5 text-sm text-charcoal hover:bg-museum-bg transition-colors"
                                                    >
                                                        <BookOpen size={14} className="text-stone flex-shrink-0" />
                                                        My Bookings
                                                    </Link>
                                                    <Link
                                                        to="/tickets"
                                                        role="menuitem"
                                                        onClick={() => setUserMenuOpen(false)}
                                                        className="flex items-center gap-3 px-4 py-2.5 text-sm text-charcoal hover:bg-museum-bg transition-colors"
                                                    >
                                                        <Ticket size={14} className="text-stone flex-shrink-0" />
                                                        My Tickets
                                                    </Link>
                                                </div>

                                                <div className="border-t border-museum-border pt-1">
                                                    <button
                                                        role="menuitem"
                                                        onClick={handleSignOut}
                                                        className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-charcoal hover:bg-red-50 hover:text-red-700 transition-colors"
                                                    >
                                                        <LogOut size={14} className="flex-shrink-0" />
                                                        Sign Out
                                                    </button>
                                                </div>
                                            </motion.div>
                                        )}
                                    </AnimatePresence>
                                </div>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => openAuthModal()}
                                    className={`px-4 py-2 text-sm font-medium rounded-full border transition-all
                    ${isScrolled || !isHeroPage
                                            ? 'border-charcoal text-charcoal hover:bg-charcoal hover:text-white'
                                            : 'border-white/60 text-white hover:bg-white/10'
                                        }`}
                                >
                                    {t('nav.signIn', 'Sign In')}
                                </button>
                            )}
                        </div>

                        {/* Mobile hamburger */}
                        <button
                            onClick={() => setMobileOpen(v => !v)}
                            className={`lg:hidden p-2 rounded-full ${textClasses} hover:bg-charcoal/8`}
                            aria-label="Toggle menu"
                            aria-expanded={mobileOpen}
                        >
                            {mobileOpen ? <X size={22} /> : <Menu size={22} />}
                        </button>
                    </div>
                </div>
            </nav>

            {/* Mobile drawer */}
            <AnimatePresence>
                {mobileOpen && (
                    <>
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="fixed inset-0 z-40 bg-black/40"
                            onClick={() => setMobileOpen(false)}
                        />
                        <motion.div
                            variants={drawer}
                            initial="hidden"
                            animate="visible"
                            exit="exit"
                            className="fixed right-0 top-0 bottom-0 z-50 w-72 bg-white shadow-modal flex flex-col"
                        >
                            <div className="flex items-center justify-between p-6 border-b border-museum-border">
                                <span className="font-serif text-2xl tracking-widest">MUSE</span>
                                <button onClick={() => setMobileOpen(false)} aria-label="Close menu">
                                    <X size={22} />
                                </button>
                            </div>

                            {/* User info in mobile menu */}
                            {user && (
                                <div className="px-6 py-4 border-b border-museum-border bg-ivory flex items-center gap-3">
                                    <UserAvatar
                                        avatarUrl={profile?.avatarUrl}
                                        name={profile?.fullName || displayName}
                                        size={36}
                                    />
                                    <div className="min-w-0">
                                        <p className="text-sm font-medium text-charcoal truncate">
                                            {profile?.fullName || displayName}
                                        </p>
                                        <p className="text-[11px] text-stone truncate">{user.email}</p>
                                    </div>
                                </div>
                            )}

                            <nav className="flex-1 p-6 space-y-1 overflow-y-auto">
                                {NAV_LINKS.map((link, i) => (
                                    <motion.div key={link.to} variants={staggerItem} initial="hidden" animate="visible" custom={i}>
                                        <Link
                                            to={link.to}
                                            onClick={() => setMobileOpen(false)}
                                            className={`block px-4 py-3 rounded-xl text-sm font-medium transition-colors
                        ${location.pathname === link.to ? 'bg-ivory text-charcoal' : 'text-charcoal-600 hover:bg-ivory'}`}
                                        >
                                            {t(link.key)}
                                        </Link>
                                    </motion.div>
                                ))}

                                {user && (
                                    <>
                                        <div className="pt-3 border-t border-museum-border mt-3">
                                            <p className="text-[10px] font-semibold text-stone uppercase tracking-widest px-4 mb-2">Account</p>
                                            <Link to="/bookings" onClick={() => setMobileOpen(false)} className="flex items-center gap-3 px-4 py-2.5 text-sm text-charcoal-600 hover:bg-ivory rounded-xl">
                                                <BookOpen size={14} /> My Bookings
                                            </Link>
                                            <Link to="/tickets" onClick={() => setMobileOpen(false)} className="flex items-center gap-3 px-4 py-2.5 text-sm text-charcoal-600 hover:bg-ivory rounded-xl">
                                                <Ticket size={14} /> My Tickets
                                            </Link>
                                        </div>
                                    </>
                                )}
                            </nav>

                            <div className="p-6 border-t border-museum-border space-y-3">
                                {/* Language select */}
                                <div className="space-y-1">
                                    <p className="text-xs text-stone font-medium uppercase tracking-wider px-2 mb-2">Language</p>
                                    <div className="grid grid-cols-2 gap-2">
                                        {SUPPORTED_LANGUAGES.map(lang => (
                                            <button
                                                key={lang.code}
                                                onClick={() => { changeLanguage(lang.code as AppLanguage); setMobileOpen(false) }}
                                                className={`text-sm py-2 px-3 rounded-lg border text-left transition-colors
                          ${i18n.language === lang.code
                                                    ? 'border-gold text-gold bg-ivory font-medium'
                                                    : 'border-museum-border text-charcoal-600 hover:bg-museum-bg'
                                                }`}
                                            >
                                                {lang.nativeName}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {user ? (
                                    <button
                                        onClick={handleSignOut}
                                        className="btn-secondary w-full justify-center flex items-center gap-2"
                                    >
                                        <LogOut size={14} />
                                        {t('nav.signOut', 'Sign Out')}
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => { setMobileOpen(false); openAuthModal() }}
                                        className="btn-primary w-full justify-center"
                                    >
                                        {t('nav.signIn', 'Sign In')}
                                    </button>
                                )}
                            </div>
                        </motion.div>
                    </>
                )}
            </AnimatePresence>

            {/* Click outside to close lang dropdown */}
            {langOpen && (
                <div className="fixed inset-0 z-40" onClick={() => setLangOpen(false)} />
            )}
        </>
    )
}
