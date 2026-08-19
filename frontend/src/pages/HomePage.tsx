import React, { useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { motion } from 'framer-motion'
import { useGSAP } from '@gsap/react'
import { gsap, ScrollTrigger } from '@/animations/gsap'
import { ArrowRight, MapPin, Compass, MessageCircle, Star, Clock, ChevronRight } from 'lucide-react'
import { fadeUp, staggerContainer, staggerItem } from '@/animations/variants'

// ---------- HERO SECTION ----------
function HeroSection() {
    const { t } = useTranslation()
    const navigate = useNavigate()
    const heroRef = useRef<HTMLDivElement>(null)
    const bgRef = useRef<HTMLDivElement>(null)
    const overlayRef = useRef<HTMLDivElement>(null)
    const logoRef = useRef<HTMLDivElement>(null)
    const headingRef = useRef<HTMLDivElement>(null)
    const subtitleRef = useRef<HTMLDivElement>(null)
    const actionsRef = useRef<HTMLDivElement>(null)

    useGSAP(() => {
        if (!heroRef.current) return
        const tl = gsap.timeline({ defaults: { ease: 'power4.out' } })

        tl.from(bgRef.current, { opacity: 0, scale: 1.05, duration: 1.5 }, 0)
            .from(overlayRef.current, { opacity: 0, duration: 1.0 }, 0.1)
            .from(logoRef.current, { opacity: 0, y: -20, duration: 0.8 }, 0.4)
            .from(headingRef.current?.querySelectorAll('.word') ?? [], {
                opacity: 0, y: 32, duration: 0.8, stagger: 0.08
            }, 0.65)
            .from(subtitleRef.current, { opacity: 0, y: 20, duration: 0.7 }, 0.9)
            .from(actionsRef.current?.children ?? [], {
                opacity: 0, y: 24, duration: 0.7, stagger: 0.1
            }, 1.05)

        // Subtle parallax on scroll
        gsap.to(bgRef.current, {
            yPercent: 20,
            ease: 'none',
            scrollTrigger: {
                trigger: heroRef.current,
                start: 'top top',
                end: 'bottom top',
                scrub: true,
            },
        })
    }, { scope: heroRef })

    const heading = t('hero.heading')
    const words = heading.split(' ')

    return (
        <section
            ref={heroRef}
            className="relative min-h-screen flex flex-col items-center justify-center overflow-hidden"
            aria-label="Hero"
        >
            {/* Background image with subtle cultural gradient */}
            <div
                ref={bgRef}
                className="absolute inset-0 bg-gradient-to-br from-charcoal-950 via-charcoal-900 to-charcoal-800"
                style={{
                    backgroundImage: `
            radial-gradient(ellipse at 30% 40%, rgba(184, 134, 11, 0.08) 0%, transparent 60%),
            radial-gradient(ellipse at 70% 60%, rgba(140, 98, 57, 0.08) 0%, transparent 60%),
            linear-gradient(135deg, #1a1a1a 0%, #2a2520 50%, #1e1a16 100%)
          `,
                }}
            />

            {/* Grid texture overlay */}
            <div
                className="absolute inset-0 opacity-[0.04]"
                style={{
                    backgroundImage: `url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23ffffff' fill-opacity='1'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")`,
                }}
            />

            {/* Overlay gradient */}
            <div
                ref={overlayRef}
                className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-black/30"
            />

            {/* Content */}
            <div className="relative z-10 section-container text-center px-4">
                {/* MUSE logotype */}
                <div ref={logoRef} className="mb-8">
                    <span className="section-label text-white/50 mb-4 block tracking-[0.35em]">
                        {t('hero.tagline')}
                    </span>
                    <h1 className="font-serif text-white" style={{ fontSize: 'clamp(4rem, 12vw, 9rem)', letterSpacing: '0.2em', fontWeight: 300, lineHeight: 1 }}>
                        MUSE
                    </h1>
                </div>

                {/* Main heading — word-by-word reveal */}
                <div ref={headingRef} className="mb-6 text-balance">
                    <div className="font-serif text-white/90 leading-tight" style={{ fontSize: 'clamp(1.5rem, 4vw, 2.75rem)', fontWeight: 300 }}>
                        {words.map((word, i) => (
                            <span key={i} className="word inline-block mr-[0.3em]">{word}</span>
                        ))}
                    </div>
                </div>

                {/* Subtitle */}
                <p ref={subtitleRef} className="text-white/60 font-sans font-light text-base sm:text-lg max-w-lg mx-auto mb-14 leading-relaxed">
                    {t('hero.subtitle')}
                </p>

                {/* Action cards */}
                <div ref={actionsRef} className="flex flex-col sm:flex-row items-center justify-center gap-4 max-w-3xl mx-auto">
                    <HeroActionCard
                        icon={<MapPin size={22} />}
                        title={t('hero.cta.nearby')}
                        onClick={() => navigate('/nearby')}
                        accent="gold"
                    />
                    <HeroActionCard
                        icon={<Compass size={22} />}
                        title={t('hero.cta.plan')}
                        onClick={() => navigate('/plan')}
                        accent="bronze"
                    />
                    <HeroActionCard
                        icon={<MessageCircle size={22} />}
                        title={t('hero.cta.chat')}
                        onClick={() => navigate('/chat')}
                        accent="stone"
                    />
                </div>
            </div>

            {/* Scroll indicator */}
            <motion.div
                className="absolute bottom-8 left-1/2 -translate-x-1/2"
                animate={{ y: [0, 8, 0] }}
                transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
            >
                <div className="w-px h-12 bg-gradient-to-b from-white/0 via-white/40 to-white/0 mx-auto" />
            </motion.div>
        </section>
    )
}

function HeroActionCard({
    icon, title, onClick, accent,
}: {
    icon: React.ReactNode
    title: string
    onClick: () => void
    accent: 'gold' | 'bronze' | 'stone'
}) {
    const accentClasses = {
        gold: 'group-hover:text-gold-light',
        bronze: 'group-hover:text-bronze-light',
        stone: 'group-hover:text-stone-light',
    }

    return (
        <motion.button
            onClick={onClick}
            whileHover={{ y: -4 }}
            whileTap={{ scale: 0.97 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="group relative flex items-center gap-4 px-6 py-4 rounded-2xl
                 bg-white/8 border border-white/20 backdrop-blur-sm text-left w-full sm:w-auto
                 hover:bg-white/14 hover:border-white/40 transition-all duration-300 cursor-pointer"
            aria-label={title}
        >
            <div className={`flex-shrink-0 p-2.5 rounded-xl bg-white/10 text-white transition-colors duration-300 ${accentClasses[accent]}`}>
                {icon}
            </div>
            <span className="font-sans text-white font-medium text-sm leading-snug pr-4">{title}</span>
            <ArrowRight
                size={16}
                className="absolute right-5 text-white/40 group-hover:text-white/80 group-hover:translate-x-1 transition-all duration-300"
            />
        </motion.button>
    )
}

// ---------- FEATURED MUSEUMS SECTION ----------
function FeaturedMuseumsSection() {
    const { t } = useTranslation()
    const sectionRef = useRef<HTMLDivElement>(null)

    useGSAP(() => {
        if (!sectionRef.current) return
        const ctx = gsap.context(() => {
            gsap.from('.featured-label', {
                opacity: 0, y: 20, duration: 0.8, ease: 'power3.out',
                scrollTrigger: { trigger: '.featured-label', start: 'top 85%' }
            })
            gsap.from('.featured-heading', {
                opacity: 0, y: 24, duration: 0.8, ease: 'power3.out',
                scrollTrigger: { trigger: '.featured-heading', start: 'top 85%' }
            })
            gsap.from('.museum-card-placeholder', {
                opacity: 0, y: 30, duration: 0.8, stagger: 0.1, ease: 'power3.out',
                scrollTrigger: { trigger: '.museum-card-placeholder', start: 'top 85%' }
            })
        }, sectionRef)
        return () => ctx.revert()
    }, { scope: sectionRef })

    return (
        <section ref={sectionRef} className="py-24 bg-museum-bg">
            <div className="section-container">
                <div className="text-center mb-14">
                    <p className="featured-label section-label mb-4">{t('explore.title')}</p>
                    <h2 className="featured-heading font-serif text-4xl lg:text-5xl font-light text-charcoal">
                        Discover Something New
                    </h2>
                </div>

                {/* Placeholder museum cards that load real data when API is connected */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {[...Array(3)].map((_, i) => (
                        <MuseumCardSkeleton key={i} className="museum-card-placeholder" />
                    ))}
                </div>

                <div className="text-center mt-12">
                    <Link to="/explore" className="btn-secondary">
                        {t('explore.viewAll')} <ArrowRight size={16} />
                    </Link>
                </div>
            </div>
        </section>
    )
}

function MuseumCardSkeleton({ className = '' }: { className?: string }) {
    return (
        <div className={`card rounded-card overflow-hidden ${className}`}>
            <div className="skeleton h-52 w-full rounded-none" />
            <div className="p-5 space-y-3">
                <div className="skeleton h-5 w-3/4 rounded" />
                <div className="skeleton h-4 w-1/2 rounded" />
                <div className="flex gap-2 pt-1">
                    <div className="skeleton h-6 w-16 rounded-full" />
                    <div className="skeleton h-6 w-16 rounded-full" />
                </div>
            </div>
        </div>
    )
}

// ---------- HOW IT WORKS ----------
function HowItWorksSection() {
    const { t } = useTranslation()
    const sectionRef = useRef<HTMLDivElement>(null)

    useGSAP(() => {
        if (!sectionRef.current) return
        const ctx = gsap.context(() => {
            gsap.from('.step-card', {
                opacity: 0, y: 36, duration: 0.8, stagger: 0.15, ease: 'power3.out',
                scrollTrigger: { trigger: '.step-card', start: 'top 85%' }
            })
        }, sectionRef)
        return () => ctx.revert()
    }, { scope: sectionRef })

    const steps = [
        { num: '01', icon: '🔭', title: 'Discover', desc: 'Find real museums near you or at any destination worldwide.' },
        { num: '02', icon: '✨', title: 'Personalize', desc: 'Tell MUSE your interests and MUSE learns your taste.' },
        { num: '03', icon: '🗺️', title: 'Plan', desc: 'MUSE builds a smart cultural itinerary with real routes.' },
        { num: '04', icon: '🎭', title: 'Experience', desc: 'Book tickets and explore — all in one place.' },
    ]

    return (
        <section ref={sectionRef} className="py-24 bg-charcoal-950">
            <div className="section-container">
                <div className="text-center mb-16">
                    <p className="section-label text-stone mb-4">How It Works</p>
                    <h2 className="font-serif text-4xl lg:text-5xl font-light text-ivory">
                        Your journey starts here
                    </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                    {steps.map(step => (
                        <div key={step.num} className="step-card text-center group">
                            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-white/5 border border-white/10 text-3xl mb-6 group-hover:bg-white/10 transition-colors duration-300">
                                {step.icon}
                            </div>
                            <p className="section-label text-white/30 mb-2">{step.num}</p>
                            <h3 className="font-serif text-2xl font-light text-ivory mb-3">{step.title}</h3>
                            <p className="text-sm text-white/50 font-light leading-relaxed">{step.desc}</p>
                        </div>
                    ))}
                </div>
            </div>
        </section>
    )
}

// ---------- AI CONCIERGE SECTION ----------
function AIConciergeSection() {
    const { t } = useTranslation()
    const sectionRef = useRef<HTMLDivElement>(null)

    useGSAP(() => {
        const ctx = gsap.context(() => {
            gsap.from('.ai-content', {
                opacity: 0, y: 30, duration: 1, ease: 'power3.out',
                scrollTrigger: { trigger: '.ai-content', start: 'top 80%' }
            })
        }, sectionRef)
        return () => ctx.revert()
    }, { scope: sectionRef })

    return (
        <section ref={sectionRef} className="py-24 bg-ivory">
            <div className="section-container">
                <div className="ai-content grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
                    {/* Left */}
                    <div>
                        <p className="section-label mb-4">AI Concierge</p>
                        <h2 className="font-serif text-4xl lg:text-5xl font-light text-charcoal mb-6">
                            Tell MUSE what<br />you're looking for.
                        </h2>
                        <p className="text-museum-muted leading-relaxed mb-8 max-w-md">
                            Describe your trip in any language — English, Hindi, Marathi, or French.
                            MUSE understands your intent, searches real museums, and plans your perfect cultural journey.
                        </p>
                        <Link to="/chat" className="btn-primary">
                            <MessageCircle size={16} />
                            {t('nav.chat')}
                            <ArrowRight size={16} />
                        </Link>
                    </div>

                    {/* Right — chat preview mockup */}
                    <div className="bg-white rounded-2xl border border-museum-border shadow-card p-6 space-y-4">
                        <div className="flex items-center gap-3 pb-4 border-b border-museum-border">
                            <div className="w-8 h-8 rounded-full bg-charcoal flex items-center justify-center">
                                <span className="text-white text-xs font-serif">M</span>
                            </div>
                            <span className="font-medium text-sm text-charcoal">MUSE AI Concierge</span>
                            <span className="ml-auto text-xs text-stone bg-green-50 text-green-600 px-2 py-0.5 rounded-full font-medium">Online</span>
                        </div>

                        <ChatBubble role="assistant" text="What kind of cultural experience are you looking for today?" />
                        <ChatBubble role="user" text="I'm visiting Mumbai for 3 days with my parents. We love Indian history and art." />
                        <div className="flex gap-3">
                            <div className="w-7 h-7 rounded-full bg-charcoal flex-shrink-0 flex items-center justify-center mt-1">
                                <span className="text-white text-xs font-serif">M</span>
                            </div>
                            <div className="bg-ivory rounded-xl rounded-tl-none px-4 py-3 text-sm text-charcoal leading-relaxed">
                                <div className="flex items-center gap-2 text-gold text-xs font-medium mb-2">
                                    <span className="w-1.5 h-1.5 rounded-full bg-gold animate-pulse" />
                                    Finding museums in Mumbai…
                                </div>
                                MUSE found <strong>12 museums</strong> matching your interests — including the Chhatrapati Shivaji Maharaj Vastu Sangrahalaya and Dr. Bhau Daji Lad Mumbai City Museum. Creating your 3-day itinerary…
                            </div>
                        </div>

                        <div className="pt-2 flex gap-2">
                            {['History', 'Art', 'Architecture'].map(tag => (
                                <span key={tag} className="tag cursor-pointer hover:bg-ivory-200 transition-colors">{tag}</span>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </section>
    )
}

function ChatBubble({ role, text }: { role: 'user' | 'assistant'; text: string }) {
    return (
        <div className={`flex ${role === 'user' ? 'justify-end' : 'gap-3'}`}>
            {role === 'assistant' && (
                <div className="w-7 h-7 rounded-full bg-charcoal flex-shrink-0 flex items-center justify-center mt-1">
                    <span className="text-white text-xs font-serif">M</span>
                </div>
            )}
            <div className={`max-w-[80%] px-4 py-3 rounded-xl text-sm leading-relaxed
        ${role === 'user'
                    ? 'bg-charcoal text-ivory rounded-tr-none'
                    : 'bg-ivory text-charcoal rounded-tl-none'
                }`}>
                {text}
            </div>
        </div>
    )
}

// ---------- FINAL CTA ----------
function FinalCTASection() {
    const { t } = useTranslation()
    const sectionRef = useRef<HTMLDivElement>(null)

    useGSAP(() => {
        const ctx = gsap.context(() => {
            gsap.from('.cta-content', {
                opacity: 0, y: 32, duration: 1, ease: 'power3.out',
                scrollTrigger: { trigger: '.cta-content', start: 'top 80%' }
            })
        }, sectionRef)
        return () => ctx.revert()
    }, { scope: sectionRef })

    return (
        <section ref={sectionRef} className="py-32 bg-charcoal-950 relative overflow-hidden">
            {/* Decorative circle */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] rounded-full border border-white/5 pointer-events-none" />
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[400px] h-[400px] rounded-full border border-white/5 pointer-events-none" />

            <div className="section-container text-center relative z-10">
                <div className="cta-content">
                    <p className="section-label text-stone mb-6">Ready to explore?</p>
                    <h2 className="font-serif text-4xl lg:text-6xl font-light text-ivory mb-8">
                        Begin your cultural journey.
                    </h2>
                    <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                        <Link to="/chat" className="btn-gold px-8 py-4 text-base">
                            <MessageCircle size={18} />
                            Ask MUSE
                        </Link>
                        <Link to="/explore" className="btn-secondary px-8 py-4 text-base border-white/30 text-ivory hover:bg-white/10 hover:text-ivory hover:border-white/30">
                            Explore Museums
                            <ArrowRight size={16} />
                        </Link>
                    </div>
                </div>
            </div>
        </section>
    )
}

// ---------- PAGE EXPORT ----------
export default function HomePage() {
    return (
        <main>
            <HeroSection />
            <FeaturedMuseumsSection />
            <HowItWorksSection />
            <AIConciergeSection />
            <FinalCTASection />
        </main>
    )
}
