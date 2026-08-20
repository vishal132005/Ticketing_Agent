import React, { useRef, useEffect } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { motion, AnimatePresence } from 'framer-motion'
import { Menu, X, Globe, MapPin, ChevronDown, User } from 'lucide-react'
import { useGSAP } from '@gsap/react'
import { gsap, ScrollTrigger } from '@/animations/gsap'
import { useAuth } from '@/contexts/AuthContext'
import { drawer, staggerItem } from '@/animations/variants'
import type { AppLanguage } from '@/types'

const LANGUAGES: { code: AppLanguage; label: string; native: string }[] = [
    { code: 'en', label: 'English', native: 'English' },
    { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
    { code: 'mr', label: 'Marathi', native: 'मराठी' },
    { code: 'fr', label: 'French', native: 'Français' },
]

const NAV_LINKS = [
    { to: '/explore', key: 'nav.explore' },
    { to: '/nearby', key: 'nav.nearby' },
    { to: '/plan', key: 'nav.plan' },
    { to: '/chat', key: 'nav.chat' },
    { to: '/admin', key: 'Admin' },
]

export default function Navbar() {
    const { t, i18n } = useTranslation()
    const location = useLocation()
    const navigate = useNavigate()
    const { user, signOut } = useAuth()

    const navRef = useRef<HTMLElement>(null)
    const [mobileOpen, setMobileOpen] = React.useState(false)
    const [langOpen, setLangOpen] = React.useState(false)
    const [isScrolled, setIsScrolled] = React.useState(false)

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

    const changeLanguage = (lang: AppLanguage) => {
        i18n.changeLanguage(lang)
        localStorage.setItem('muse_language', lang)
        setLangOpen(false)
    }

    const currentLang = LANGUAGES.find(l => l.code === i18n.language) || LANGUAGES[0]

    const navClasses = [
        'fixed top-0 left-0 right-0 z-50 transition-all duration-500',
        isScrolled || !isHeroPage
            ? 'bg-white/95 backdrop-blur-md border-b border-museum-border shadow-nav'
            : 'bg-transparent',
    ].join(' ')

    const textClasses = isScrolled || !isHeroPage ? 'text-charcoal' : 'text-white'
    const logoClasses = isScrolled || !isHeroPage ? 'text-charcoal' : 'text-white'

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
                                >
                                    <Globe size={15} />
                                    <span className="font-medium">{currentLang.native}</span>
                                    <ChevronDown size={13} className={`transition-transform ${langOpen ? 'rotate-180' : ''}`} />
                                </button>

                                <AnimatePresence>
                                    {langOpen && (
                                        <motion.div
                                            initial={{ opacity: 0, y: 8, scale: 0.97 }}
                                            animate={{ opacity: 1, y: 0, scale: 1 }}
                                            exit={{ opacity: 0, y: 4, scale: 0.97 }}
                                            transition={{ duration: 0.2 }}
                                            className="absolute right-0 top-full mt-2 w-44 bg-white rounded-xl border border-museum-border shadow-modal py-1 z-60"
                                        >
                                            {LANGUAGES.map(lang => (
                                                <button
                                                    key={lang.code}
                                                    onClick={() => changeLanguage(lang.code)}
                                                    className={`w-full text-left px-4 py-2.5 text-sm transition-colors
                            ${i18n.language === lang.code
                                                            ? 'text-gold font-medium bg-ivory'
                                                            : 'text-charcoal hover:bg-museum-bg'
                                                        }`}
                                                >
                                                    <span className="font-medium">{lang.native}</span>
                                                    <span className="text-stone ml-2 text-xs">{lang.label}</span>
                                                </button>
                                            ))}
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            </div>

                            {/* Auth */}
                            {user ? (
                                <div className="relative group">
                                    <button className={`flex items-center gap-2 px-3 py-2 rounded-full text-sm ${textClasses} hover:bg-charcoal/8`}>
                                        <User size={16} />
                                    </button>
                                    <div className="absolute right-0 top-full mt-2 w-44 bg-white rounded-xl border border-museum-border shadow-modal py-1 z-60 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none group-hover:pointer-events-auto">
                                        <Link to="/profile" className="block px-4 py-2.5 text-sm text-charcoal hover:bg-museum-bg">{t('nav.profile')}</Link>
                                        <Link to="/bookings" className="block px-4 py-2.5 text-sm text-charcoal hover:bg-museum-bg">{t('nav.bookings')}</Link>
                                        <Link to="/tickets" className="block px-4 py-2.5 text-sm text-charcoal hover:bg-museum-bg">{t('nav.tickets')}</Link>
                                        <hr className="my-1 border-museum-border" />
                                        <button onClick={signOut} className="w-full text-left px-4 py-2.5 text-sm text-charcoal hover:bg-museum-bg">
                                            {t('nav.signOut')}
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <Link
                                    to="/auth"
                                    className={`px-4 py-2 text-sm font-medium rounded-full border transition-all
                    ${isScrolled || !isHeroPage
                                            ? 'border-charcoal text-charcoal hover:bg-charcoal hover:text-white'
                                            : 'border-white/60 text-white hover:bg-white/10'
                                        }`}
                                >
                                    {t('nav.signIn')}
                                </Link>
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

            {/* Mobile overlay */}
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

                            <nav className="flex-1 p-6 space-y-1">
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
                            </nav>

                            <div className="p-6 border-t border-museum-border space-y-3">
                                {/* Language select */}
                                <div className="space-y-1">
                                    <p className="text-xs text-stone font-medium uppercase tracking-wider px-2 mb-2">Language</p>
                                    <div className="grid grid-cols-2 gap-2">
                                        {LANGUAGES.map(lang => (
                                            <button
                                                key={lang.code}
                                                onClick={() => { changeLanguage(lang.code); setMobileOpen(false) }}
                                                className={`text-sm py-2 px-3 rounded-lg border text-left transition-colors
                          ${i18n.language === lang.code
                                                        ? 'border-gold text-gold bg-ivory font-medium'
                                                        : 'border-museum-border text-charcoal-600 hover:bg-museum-bg'
                                                    }`}
                                            >
                                                {lang.native}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {user ? (
                                    <button onClick={() => { signOut(); setMobileOpen(false) }} className="btn-secondary w-full justify-center">
                                        {t('nav.signOut')}
                                    </button>
                                ) : (
                                    <Link to="/auth" onClick={() => setMobileOpen(false)} className="btn-primary w-full justify-center">
                                        {t('nav.signIn')}
                                    </Link>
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
