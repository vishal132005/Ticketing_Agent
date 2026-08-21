import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { motion } from 'framer-motion'
import { MapPin, Star, Clock, ArrowRight, Navigation } from 'lucide-react'
import type { Museum } from '@/types'
import { imageHover, cardHover } from '@/animations/variants'

interface MuseumCardProps {
    museum: Museum
    showDistance?: boolean
}

export default function MuseumCard({ museum, showDistance = false }: MuseumCardProps) {
    const { t } = useTranslation()
    const navigate = useNavigate()

    const primaryPhoto = museum.heroImage || museum.images?.[0]?.thumbnailUrl || museum.images?.[0]?.url || museum.photos?.[0]
    const isOpen = museum.openingHours?.isOpen

    const distanceLabel = museum.distanceKm
        ? `${museum.distanceKm < 1 ? (museum.distanceKm * 1000).toFixed(0) + 'm' : museum.distanceKm.toFixed(1) + ' km'} away`
        : museum.distanceMeters
            ? `${(museum.distanceMeters / 1000).toFixed(1)} km away`
            : null

    return (
        <motion.div
            variants={cardHover}
            initial="rest"
            whileHover="hover"
            className="card card-hover rounded-card overflow-hidden cursor-pointer group h-full flex flex-col"
            onClick={() => navigate(`/museums/${museum.id}`)}
            role="article"
            aria-label={museum.name}
        >
            {/* Image (16:10 aspect ratio approx) */}
            <div className="relative overflow-hidden aspect-[16/10] bg-charcoal-100 flex-shrink-0">
                {primaryPhoto ? (
                    <motion.img
                        variants={imageHover}
                        src={primaryPhoto}
                        alt={museum.name}
                        className="w-full h-full object-cover"
                        loading="lazy"
                        onError={(e) => {
                            (e.target as HTMLImageElement).style.display = 'none'
                        }}
                    />
                ) : (
                    <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-charcoal-100 to-charcoal-200">
                        <span className="text-4xl opacity-30">🏛️</span>
                    </div>
                )}

                {/* Status badge */}
                {museum.openingHours !== undefined && (
                    <div className={`absolute top-3 left-3 px-2.5 py-1 rounded-full text-xs font-medium
            ${isOpen ? 'bg-green-500/90 text-white' : 'bg-black/60 text-white/80'}`}>
                        {isOpen ? t('nearby.open') : t('nearby.closed')}
                    </div>
                )}

                {/* Distance badge */}
                {showDistance && distanceLabel && (
                    <div className="absolute top-3 right-3 bg-white/95 backdrop-blur-sm px-2.5 py-1 rounded-full text-xs font-medium text-charcoal flex items-center gap-1 shadow-sm">
                        <Navigation size={10} />
                        {distanceLabel}
                    </div>
                )}
            </div>

            {/* Content */}
            <div className="p-5 flex flex-col flex-1">
                {/* Location */}
                {(museum.location.city || museum.location.address) && (
                    <div className="flex items-center gap-1 text-xs text-stone mb-2">
                        <MapPin size={11} />
                        <span className="truncate">
                            {museum.location.city || museum.location.address}
                        </span>
                    </div>
                )}

                {/* Name */}
                <h3 className="font-serif text-lg font-medium text-charcoal leading-snug mb-2 line-clamp-2 group-hover:text-gold-dark transition-colors duration-200">
                    {museum.name}
                </h3>

                {/* Description */}
                {(museum.shortDescription || museum.description) && (
                    <p className="text-sm text-museum-muted leading-relaxed line-clamp-2 flex-1">
                        {museum.shortDescription || museum.description}
                    </p>
                )}
                
                {/* Attribution */}
                {museum.wikipedia && (
                    <p className="text-[10px] text-stone/70 mt-1 mb-2">
                        Source: <a href={museum.wikipedia.url} target="_blank" rel="noopener noreferrer" className="hover:underline hover:text-gold-dark" onClick={(e) => e.stopPropagation()}>Wikipedia</a>
                    </p>
                )}

                {/* Meta row */}
                <div className="flex items-center justify-between mt-auto pt-3 border-t border-museum-border">
                    <div className="flex items-center gap-3">
                        {museum.rating !== undefined && (
                            <div className="flex items-center gap-1 text-xs text-charcoal-600">
                                <Star size={12} className="text-gold fill-gold" />
                                <span className="font-medium">{museum.rating.toFixed(1)}</span>
                            </div>
                        )}
                        {museum.aiProfile?.recommendedDuration && (
                            <div className="flex items-center gap-1 text-xs text-stone">
                                <Clock size={11} />
                                <span>{museum.aiProfile.recommendedDuration}m</span>
                            </div>
                        )}
                    </div>

                    <div className="flex items-center gap-1 text-xs text-gold font-medium group-hover:gap-2 transition-all duration-200">
                        <span>Explore with MUSE</span>
                        <ArrowRight size={12} />
                    </div>
                </div>

                {/* Highlights / Categories */}
                <div className="flex flex-wrap gap-1.5 mt-3">
                    {(museum.highlights && museum.highlights.length > 0 ? museum.highlights : museum.categories?.slice(0, 3) || []).map(cat => (
                        <span key={cat} className="tag text-xs bg-stone/10 text-charcoal border-none px-2 py-0.5 rounded">
                            {cat.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()).slice(0, 20)}
                        </span>
                    ))}
                </div>
            </div>
        </motion.div>
    )
}
