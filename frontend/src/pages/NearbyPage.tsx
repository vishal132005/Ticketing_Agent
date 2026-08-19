import { useRef, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { motion, AnimatePresence } from 'framer-motion'
import { MapPin, Navigation, AlertCircle, RefreshCw } from 'lucide-react'
import { useGSAP } from '@gsap/react'
import { gsap } from '@/animations/gsap'
import { useLocation as useLocationCtx } from '@/contexts/LocationContext'
import { museumService } from '@/services/museumService'
import { staggerContainer, staggerItem, pageTransition } from '@/animations/variants'
import type { Museum } from '@/types'
import MuseumCard from '@/components/museum/MuseumCard'

export default function NearbyPage() {
    const { t } = useTranslation()
    const { currentLocation, isLocating, locationError, requestLocation } = useLocationCtx()
    const [museums, setMuseums] = useState<Museum[]>([])
    const [isFetching, setIsFetching] = useState(false)
    const [fetchError, setFetchError] = useState<string | null>(null)
    const cardsRef = useRef<HTMLDivElement>(null)

    // Auto-request location on mount
    useEffect(() => {
        requestLocation()
    }, [])

    // Fetch museums when location is obtained
    useEffect(() => {
        if (!currentLocation) return
        setIsFetching(true)
        setFetchError(null)
        museumService.getNearby({
            lat: currentLocation.latitude,
            lng: currentLocation.longitude,
            radius: 10000,
            limit: 12,
        })
            .then(setMuseums)
            .catch(err => setFetchError(err.message || 'Failed to load museums'))
            .finally(() => setIsFetching(false))
    }, [currentLocation])

    useGSAP(() => {
        if (!cardsRef.current || museums.length === 0) return
        gsap.from('.nearby-card', {
            opacity: 0, y: 28, duration: 0.7, stagger: 0.08, ease: 'power3.out',
            delay: 0.1,
        })
    }, { scope: cardsRef, dependencies: [museums] })

    const isLoading = isLocating || isFetching

    return (
        <motion.div {...pageTransition} className="min-h-screen bg-museum-bg pt-20">
            {/* Header */}
            <div className="bg-charcoal-950 py-16">
                <div className="section-container text-center">
                    <p className="section-label text-stone mb-4">Explore</p>
                    <h1 className="font-serif text-4xl lg:text-5xl font-light text-ivory mb-3">
                        {t('nearby.title')}
                    </h1>
                    {currentLocation?.city && (
                        <div className="flex items-center justify-center gap-2 text-white/50 text-sm">
                            <MapPin size={14} />
                            <span>{currentLocation.city}{currentLocation.country ? `, ${currentLocation.country}` : ''}</span>
                        </div>
                    )}
                </div>
            </div>

            <div className="section-container py-12">
                {/* Requesting location */}
                <AnimatePresence mode="wait">
                    {isLocating && !currentLocation && (
                        <motion.div
                            key="locating"
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0 }}
                            className="flex flex-col items-center justify-center py-24 text-center"
                        >
                            <div className="relative mb-6">
                                <div className="w-16 h-16 rounded-full bg-charcoal/8 flex items-center justify-center">
                                    <Navigation size={24} className="text-charcoal animate-pulse" />
                                </div>
                                <div className="absolute inset-0 rounded-full border-2 border-gold/30 animate-ping" />
                            </div>
                            <h2 className="font-serif text-2xl text-charcoal mb-2">
                                {isLocating ? t('nearby.requesting') : t('nearby.finding')}
                            </h2>
                            <p className="text-museum-muted text-sm">
                                {isFetching ? t('nearby.finding') : ''}
                            </p>
                        </motion.div>
                    )}

                    {/* Location error */}
                    {locationError && !isLocating && (
                        <motion.div
                            key="error"
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="flex flex-col items-center justify-center py-24 text-center"
                        >
                            <AlertCircle size={48} className="text-stone mb-4" />
                            <h2 className="font-serif text-2xl text-charcoal mb-2">{t('nearby.permissionDenied')}</h2>
                            <p className="text-museum-muted text-sm mb-6 max-w-sm">{t('nearby.permissionHint')}</p>
                            <button onClick={requestLocation} className="btn-primary">
                                <RefreshCw size={16} />
                                {t('common.retry')}
                            </button>
                        </motion.div>
                    )}

                    {/* Fetching museums loading */}
                    {isFetching && currentLocation && (
                        <motion.div
                            key="fetching"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="text-center py-12"
                        >
                            <div className="flex items-center justify-center gap-3 text-museum-muted text-sm mb-8">
                                <div className="w-4 h-4 border-2 border-gold border-t-transparent rounded-full animate-spin" />
                                {t('nearby.finding')}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                                {[...Array(6)].map((_, i) => (
                                    <div key={i} className="card rounded-card overflow-hidden">
                                        <div className="skeleton h-48 w-full" />
                                        <div className="p-5 space-y-3">
                                            <div className="skeleton h-5 w-3/4 rounded" />
                                            <div className="skeleton h-4 w-1/2 rounded" />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </motion.div>
                    )}

                    {/* Results */}
                    {!isFetching && museums.length > 0 && (
                        <motion.div key="results" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                            <p className="text-sm text-museum-muted mb-6">
                                {museums.length} museums found
                                {currentLocation?.city ? ` near ${currentLocation.city}` : ''}
                            </p>
                            <div ref={cardsRef} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                                {museums.map(museum => (
                                    <div key={museum.id} className="nearby-card">
                                        <MuseumCard museum={museum} showDistance />
                                    </div>
                                ))}
                            </div>
                        </motion.div>
                    )}

                    {/* Empty state */}
                    {!isFetching && !fetchError && currentLocation && museums.length === 0 && (
                        <motion.div
                            key="empty"
                            initial={{ opacity: 0, y: 16 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="text-center py-24"
                        >
                            <div className="text-4xl mb-4">🏛️</div>
                            <h2 className="font-serif text-2xl text-charcoal mb-2">{t('nearby.noMuseums')}</h2>
                            <p className="text-museum-muted text-sm">{t('nearby.noMuseumsHint')}</p>
                        </motion.div>
                    )}

                    {/* Fetch error */}
                    {fetchError && (
                        <motion.div
                            key="fetcherr"
                            initial={{ opacity: 0, y: 16 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="text-center py-24"
                        >
                            <AlertCircle size={40} className="text-stone mx-auto mb-4" />
                            <h2 className="font-serif text-xl text-charcoal mb-2">{t('common.error')}</h2>
                            <p className="text-museum-muted text-sm mb-6">{fetchError}</p>
                            <button onClick={requestLocation} className="btn-primary">
                                <RefreshCw size={16} /> {t('common.retry')}
                            </button>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
        </motion.div>
    )
}
