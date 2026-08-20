import { useParams, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { useGSAP } from '@gsap/react'
import { gsap } from '@/animations/gsap'
import { useRef } from 'react'
import {
    MapPin, Star, Globe, Clock,
    ArrowLeft, Compass, CalendarDays, Phone,
    ExternalLink, ArrowRight,
} from 'lucide-react'
import { museumService } from '@/services/museumService'
import { pageTransition, staggerContainer, staggerItem, fadeUp } from '@/animations/variants'

// ─── Skeleton ──────────────────────────────────────────

function DetailSkeleton() {
    return (
        <div className="min-h-screen bg-museum-bg pt-16">
            <div className="skeleton h-72 w-full rounded-none" />
            <div className="section-container py-10 space-y-6 max-w-3xl">
                <div className="skeleton h-8 w-2/3 rounded" />
                <div className="skeleton h-5 w-1/3 rounded" />
                <div className="skeleton h-24 w-full rounded" />
                <div className="flex gap-3">
                    <div className="skeleton h-10 w-36 rounded-xl" />
                    <div className="skeleton h-10 w-36 rounded-xl" />
                </div>
            </div>
        </div>
    )
}

// ─── Error state ───────────────────────────────────────

function DetailError({ message, onBack }: { message: string; onBack: () => void }) {
    const { t } = useTranslation()
    return (
        <div className="min-h-screen bg-museum-bg pt-20 flex flex-col items-center justify-center text-center px-4">
            <div className="text-5xl mb-6">🏛️</div>
            <h1 className="font-serif text-2xl text-charcoal mb-2">{t('museum.notFound')}</h1>
            <p className="text-museum-muted text-sm mb-8 max-w-sm">{message}</p>
            <button onClick={onBack} className="btn-secondary flex items-center gap-2">
                <ArrowLeft size={16} />
                {t('common.back')}
            </button>
        </div>
    )
}

// ─── Opening hours ─────────────────────────────────────

function OpeningHours({ weekdayText, isOpen }: { weekdayText?: string[]; isOpen?: boolean }) {
    const { t } = useTranslation()
    if (!weekdayText || weekdayText.length === 0) return null

    return (
        <div className="card rounded-2xl p-6">
            <h3 className="font-medium text-charcoal mb-4 flex items-center gap-2">
                <Clock size={16} className="text-gold" />
                {t('museum.hours')}
                {isOpen !== undefined && (
                    <span className={`ml-auto text-xs font-medium px-2.5 py-1 rounded-full ${isOpen ? 'bg-green-100 text-green-700' : 'bg-stone/10 text-stone'}`}>
                        {isOpen ? t('nearby.open') : t('nearby.closed')}
                    </span>
                )}
            </h3>
            <div className="space-y-1.5">
                {weekdayText.map((line, i) => {
                    const [day, ...rest] = line.split(':')
                    return (
                        <div key={i} className="flex justify-between text-sm">
                            <span className="text-charcoal-600 font-medium">{day}</span>
                            <span className="text-museum-muted">{rest.join(':').trim()}</span>
                        </div>
                    )
                })}
            </div>
        </div>
    )
}

// ─── Main Page ─────────────────────────────────────────

export default function MuseumDetailPage() {
    const { id } = useParams<{ id: string }>()
    const navigate = useNavigate()
    const { t } = useTranslation()
    const heroRef = useRef<HTMLDivElement>(null)

    const { data: museum, isLoading, error } = useQuery({
        queryKey: ['museum', id],
        queryFn: () => museumService.getById(id!),
        enabled: !!id,
        staleTime: 10 * 60 * 1000,
    })

    // Hero parallax effect
    useGSAP(() => {
        if (!heroRef.current || !museum) return
        gsap.to(heroRef.current, {
            yPercent: 18,
            ease: 'none',
            scrollTrigger: {
                trigger: heroRef.current,
                start: 'top top',
                end: 'bottom top',
                scrub: true,
            },
        })
    }, { scope: heroRef, dependencies: [museum] })

    if (isLoading) return <DetailSkeleton />

    if (error || !museum) {
        const msg = (error as { message?: string })?.message || t('museum.loadError')
        return <DetailError message={msg} onBack={() => navigate(-1)} />
    }

    const primaryPhoto = museum.photos?.[0]
    const distanceLabel = museum.distanceKm
        ? `${museum.distanceKm < 1 ? (museum.distanceKm * 1000).toFixed(0) + 'm' : museum.distanceKm.toFixed(1) + ' km'} away`
        : null

    const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${museum.location.latitude},${museum.location.longitude}`

    return (
        <motion.div {...pageTransition} className="min-h-screen bg-museum-bg">
            {/* Hero Image */}
            <div className="relative h-72 sm:h-96 overflow-hidden bg-charcoal-900">
                <div ref={heroRef} className="absolute inset-0">
                    {primaryPhoto ? (
                        <img
                            src={primaryPhoto}
                            alt={museum.name}
                            className="w-full h-full object-cover"
                            onError={e => { (e.target as HTMLImageElement).style.display = 'none' }}
                        />
                    ) : (
                        <div className="w-full h-full bg-gradient-to-br from-charcoal-800 to-charcoal-900 flex items-center justify-center">
                            <span className="text-7xl opacity-20">🏛️</span>
                        </div>
                    )}
                </div>
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-black/10" />

                {/* Back button */}
                <button
                    onClick={() => navigate(-1)}
                    className="absolute top-20 left-4 sm:left-8 flex items-center gap-2 text-white/90 hover:text-white text-sm font-medium bg-black/30 backdrop-blur-sm px-4 py-2 rounded-full transition-all hover:bg-black/50"
                >
                    <ArrowLeft size={14} />
                    {t('common.back')}
                </button>

                {/* Status badge */}
                {museum.openingHours?.isOpen !== undefined && (
                    <div className={`absolute top-20 right-4 sm:right-8 px-3 py-1.5 rounded-full text-xs font-medium backdrop-blur-sm ${museum.openingHours.isOpen ? 'bg-green-500/80 text-white' : 'bg-black/50 text-white/80'}`}>
                        {museum.openingHours.isOpen ? t('nearby.open') : t('nearby.closed')}
                    </div>
                )}
            </div>

            {/* Content */}
            <div className="section-container py-8 max-w-3xl">
                <motion.div
                    variants={staggerContainer}
                    initial="hidden"
                    animate="visible"
                    className="space-y-8"
                >
                    {/* Title block */}
                    <motion.div variants={staggerItem}>
                        {/* Location */}
                        {(museum.location.city || museum.location.address) && (
                            <div className="flex items-center gap-1.5 text-sm text-stone mb-2">
                                <MapPin size={13} />
                                <span>
                                    {[museum.location.city, museum.location.country].filter(Boolean).join(', ')}
                                    {museum.location.address && !museum.location.city && museum.location.address}
                                </span>
                                {distanceLabel && (
                                    <span className="ml-2 text-xs bg-museum-border text-charcoal-600 px-2 py-0.5 rounded-full">
                                        {distanceLabel}
                                    </span>
                                )}
                            </div>
                        )}

                        <h1 className="font-serif text-3xl sm:text-4xl font-light text-charcoal mb-3 leading-tight">
                            {museum.name}
                        </h1>

                        {/* Rating + reviews */}
                        {museum.rating !== undefined && (
                            <div className="flex items-center gap-2 mb-4">
                                <div className="flex items-center gap-1.5">
                                    <Star size={16} className="text-gold fill-gold" />
                                    <span className="font-semibold text-charcoal text-sm">{museum.rating.toFixed(1)}</span>
                                </div>
                                {museum.reviewCount && (
                                    <span className="text-sm text-stone">({museum.reviewCount.toLocaleString()} reviews)</span>
                                )}
                            </div>
                        )}

                        {/* Category tags */}
                        {museum.categories && museum.categories.length > 0 && (
                            <div className="flex flex-wrap gap-2">
                                {museum.categories.map(cat => (
                                    <span key={cat} className="tag text-xs">
                                        {cat.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())}
                                    </span>
                                ))}
                            </div>
                        )}
                    </motion.div>

                    {/* CTA buttons */}
                    <motion.div variants={staggerItem} className="flex flex-wrap gap-3">
                        <button
                            onClick={() => navigate(`/plan?destination=${encodeURIComponent(museum.location.city || museum.name)}`)}
                            className="btn-primary flex items-center gap-2"
                        >
                            <CalendarDays size={16} />
                            {t('museum.planVisit')}
                        </button>
                        <a
                            href={mapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-secondary flex items-center gap-2"
                        >
                            <Compass size={16} />
                            {t('common.openInMaps')}
                        </a>
                    </motion.div>

                    {/* Description */}
                    {museum.description && (
                        <motion.div variants={staggerItem} className="card rounded-2xl p-6">
                            <h2 className="font-medium text-charcoal mb-3">{t('museum.about')}</h2>
                            <p className="text-museum-muted leading-relaxed text-sm">{museum.description}</p>
                        </motion.div>
                    )}

                    {/* AI highlights */}
                    {museum.aiProfile?.highlights && museum.aiProfile.highlights.length > 0 && (
                        <motion.div variants={staggerItem} className="card rounded-2xl p-6">
                            <h2 className="font-medium text-charcoal mb-4">{t('museum.highlights')}</h2>
                            <ul className="space-y-2">
                                {museum.aiProfile.highlights.map((h, i) => (
                                    <li key={i} className="flex items-start gap-2 text-sm text-museum-muted">
                                        <span className="w-1.5 h-1.5 rounded-full bg-gold mt-1.5 flex-shrink-0" />
                                        {h}
                                    </li>
                                ))}
                            </ul>
                        </motion.div>
                    )}

                    {/* Opening hours */}
                    {museum.openingHours?.weekdayText && (
                        <motion.div variants={staggerItem}>
                            <OpeningHours
                                weekdayText={museum.openingHours.weekdayText}
                                isOpen={museum.openingHours.isOpen}
                            />
                        </motion.div>
                    )}

                    {/* Info row: website, phone */}
                    {(museum.website || museum.phone) && (
                        <motion.div variants={staggerItem} className="card rounded-2xl p-6 space-y-3">
                            {museum.website && (
                                <a
                                    href={museum.website}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-center gap-3 text-sm text-charcoal hover:text-gold transition-colors group"
                                >
                                    <Globe size={16} className="text-stone group-hover:text-gold transition-colors" />
                                    <span>{t('museum.website')}</span>
                                    <ExternalLink size={12} className="ml-auto text-stone" />
                                </a>
                            )}
                            {museum.phone && (
                                <a
                                    href={`tel:${museum.phone}`}
                                    className="flex items-center gap-3 text-sm text-charcoal hover:text-gold transition-colors group"
                                >
                                    <Phone size={16} className="text-stone group-hover:text-gold transition-colors" />
                                    <span>{museum.phone}</span>
                                </a>
                            )}
                        </motion.div>
                    )}

                    {/* Location section */}
                    <motion.div variants={staggerItem} className="card rounded-2xl p-6">
                        <h2 className="font-medium text-charcoal mb-3 flex items-center gap-2">
                            <MapPin size={16} className="text-gold" />
                            {t('museum.location')}
                        </h2>
                        {museum.location.address && (
                            <p className="text-sm text-museum-muted mb-4">{museum.location.address}</p>
                        )}
                        <a
                            href={mapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 text-sm text-gold font-medium hover:underline"
                        >
                            {t('common.openInMaps')}
                            <ArrowRight size={14} />
                        </a>
                    </motion.div>

                    {/* Ask MUSE about this museum */}
                    <motion.div variants={fadeUp} className="bg-charcoal-950 rounded-2xl p-6 flex items-center justify-between gap-4">
                        <div>
                            <p className="text-ivory font-medium text-sm mb-1">Want to know more?</p>
                            <p className="text-white/50 text-xs">Explore highlights, exhibits, and book tickets with MUSE</p>
                        </div>
                        <button
                            onClick={() => navigate(`/chat?museumId=${encodeURIComponent(museum.id)}`)}
                            className="btn-gold flex-shrink-0 flex items-center gap-1.5"
                        >
                            Explore with MUSE
                            <ArrowRight size={14} />
                        </button>
                    </motion.div>

                    {/* Photo gallery if multiple photos */}
                    {museum.photos && museum.photos.length > 1 && (
                        <motion.div variants={staggerItem}>
                            <h2 className="font-medium text-charcoal mb-4">Photos</h2>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                                {museum.photos.slice(1, 7).map((photo, i) => (
                                    <div key={i} className="aspect-video rounded-xl overflow-hidden bg-charcoal-100">
                                        <img
                                            src={photo}
                                            alt={`${museum.name} ${i + 2}`}
                                            className="w-full h-full object-cover hover:scale-105 transition-transform duration-500"
                                            loading="lazy"
                                            onError={e => { (e.target as HTMLImageElement).parentElement!.style.display = 'none' }}
                                        />
                                    </div>
                                ))}
                            </div>
                        </motion.div>
                    )}
                </motion.div>
            </div>
        </motion.div>
    )
}
