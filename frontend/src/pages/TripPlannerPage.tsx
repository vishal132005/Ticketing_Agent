import { useState, useEffect, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { motion, AnimatePresence } from 'framer-motion'
import {
    MapPin, Calendar, Sparkles,
    ArrowRight, ArrowLeft, Loader2, AlertCircle,
    Check, Clock, Navigation, Search, X,
} from 'lucide-react'
import { tripService } from '@/services/tripService'
import { locationService } from '@/services/locationService'
import type { LocationSearchResult } from '@/services/locationService'
import type { TripPreferences, TravelGroup, Itinerary } from '@/types'
import { pageTransition, stepForward } from '@/animations/variants'

// ─── Constants ─────────────────────────────────────────

const INTEREST_KEYS = [
    'history', 'art', 'science', 'architecture',
    'culture', 'archaeology', 'naturalHistory', 'modernArt',
    'photography', 'technology', 'childrenEducation', 'heritage',
] as const

const TRAVEL_GROUPS: { value: TravelGroup; emoji: string }[] = [
    { value: 'solo', emoji: '🧑' },
    { value: 'couple', emoji: '💑' },
    { value: 'family', emoji: '👨‍👩‍👧‍👦' },
    { value: 'friends', emoji: '👯' },
    { value: 'group', emoji: '👥' },
]

const TOTAL_STEPS = 5

// ─── Step progress bar ─────────────────────────────────

function StepIndicator({ current }: { current: number }) {
    return (
        <div className="flex items-center justify-center gap-2 mb-10">
            {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
                <div key={i} className="flex items-center gap-2">
                    <div
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-medium transition-all duration-300 ${i + 1 < current
                            ? 'bg-charcoal text-ivory'
                            : i + 1 === current
                                ? 'bg-gold text-white ring-4 ring-gold/20'
                                : 'bg-museum-border text-stone'
                            }`}
                    >
                        {i + 1 < current ? <Check size={12} /> : i + 1}
                    </div>
                    {i < TOTAL_STEPS - 1 && (
                        <div
                            className={`h-px w-8 sm:w-12 transition-all duration-300 ${i + 1 < current ? 'bg-charcoal' : 'bg-museum-border'}`}
                        />
                    )}
                </div>
            ))}
        </div>
    )
}

// ─── Step 1: Destination (search + select) ─────────────

function DestinationSearchStep({
    selected,
    onSelect,
    onClear,
}: {
    selected: LocationSearchResult | null
    onSelect: (r: LocationSearchResult) => void
    onClear: () => void
}) {
    const { t } = useTranslation()
    const [query, setQuery] = useState('')
    const [results, setResults] = useState<LocationSearchResult[]>([])
    const [searching, setSearching] = useState(false)
    const [searchError, setSearchError] = useState<string | null>(null)
    const [open, setOpen] = useState(false)
    const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const containerRef = useRef<HTMLDivElement>(null)

    // Close dropdown on outside click
    useEffect(() => {
        function handleClick(e: MouseEvent) {
            if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
                setOpen(false)
            }
        }
        document.addEventListener('mousedown', handleClick)
        return () => document.removeEventListener('mousedown', handleClick)
    }, [])

    // Debounced search
    useEffect(() => {
        if (debounceRef.current) clearTimeout(debounceRef.current)
        if (!query.trim()) {
            setResults([])
            setSearchError(null)
            setOpen(false)
            return
        }
        debounceRef.current = setTimeout(async () => {
            setSearching(true)
            setSearchError(null)
            try {
                const res = await locationService.searchLocation(query.trim())
                setResults(res)
                setOpen(true)
                if (res.length === 0) {
                    setSearchError(`No results found for "${query.trim()}"`)
                }
            } catch {
                setSearchError('Could not reach location service. Is the backend running?')
                setOpen(false)
            } finally {
                setSearching(false)
            }
        }, 400)
    }, [query])

    const handleSelect = (r: LocationSearchResult) => {
        onSelect(r)
        setOpen(false)
        setQuery('')
        setResults([])
    }

    // ── if a destination is already selected, show a confirmation chip ──
    if (selected) {
        return (
            <div className="space-y-6">
                <label className="block text-sm font-medium text-charcoal mb-3">
                    {t('plan.step1.title')}
                </label>
                <div className="flex items-center gap-3 px-4 py-4 rounded-2xl border border-gold/50 bg-gold/5 shadow-sm">
                    <div className="w-8 h-8 rounded-full bg-gold/20 flex items-center justify-center flex-shrink-0">
                        <Check size={14} className="text-gold" />
                    </div>
                    <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-charcoal truncate">
                            {selected.city || selected.name}
                        </p>
                        <p className="text-xs text-stone truncate">{selected.address}</p>
                    </div>
                    <button
                        onClick={onClear}
                        className="flex-shrink-0 flex items-center gap-1 text-xs text-stone hover:text-charcoal transition-colors"
                    >
                        <X size={12} /> Change
                    </button>
                </div>
            </div>
        )
    }

    // ── search input + dropdown ──
    return (
        <div className="space-y-4" ref={containerRef}>
            <label className="block text-sm font-medium text-charcoal mb-3">
                {t('plan.step1.title')}
            </label>
            <div className="relative">
                <MapPin size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-stone pointer-events-none" />
                <input
                    type="text"
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    placeholder={t('plan.step1.placeholder')}
                    autoFocus
                    className="w-full pl-12 pr-10 py-4 rounded-2xl border border-museum-border bg-white text-charcoal text-sm outline-none focus:border-gold/60 transition-colors shadow-sm"
                />
                <div className="absolute right-4 top-1/2 -translate-y-1/2">
                    {searching
                        ? <Loader2 size={16} className="animate-spin text-stone" />
                        : query
                            ? <Search size={16} className="text-stone" />
                            : null
                    }
                </div>

                {/* Dropdown results */}
                <AnimatePresence>
                    {open && results.length > 0 && (
                        <motion.ul
                            initial={{ opacity: 0, y: -8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -8 }}
                            transition={{ duration: 0.15 }}
                            className="absolute z-50 left-0 right-0 top-full mt-2 bg-white border border-museum-border rounded-2xl shadow-lg overflow-hidden"
                        >
                            {results.map(r => (
                                <li key={r.placeId}>
                                    <button
                                        type="button"
                                        onClick={() => handleSelect(r)}
                                        className="w-full flex items-start gap-3 px-4 py-3 hover:bg-ivory text-left transition-colors group"
                                    >
                                        <MapPin size={14} className="text-gold flex-shrink-0 mt-0.5" />
                                        <div className="min-w-0">
                                            <p className="text-sm font-medium text-charcoal truncate">
                                                {r.city || r.name}
                                            </p>
                                            <p className="text-xs text-stone truncate">{r.address}</p>
                                        </div>
                                    </button>
                                </li>
                            ))}
                        </motion.ul>
                    )}
                </AnimatePresence>
            </div>

            {/* Inline error / no-results */}
            {searchError && !searching && (
                <div className="flex items-center gap-2 text-xs text-stone px-1">
                    <AlertCircle size={13} className="flex-shrink-0" />
                    {searchError}
                </div>
            )}
        </div>
    )
}

// ─── Step 2: Dates ─────────────────────────────────────

function Step2({
    startDate,
    endDate,
    onChangeStart,
    onChangeEnd,
}: {
    startDate: string
    endDate: string
    onChangeStart: (v: string) => void
    onChangeEnd: (v: string) => void
}) {
    const { t } = useTranslation()
    const today = new Date().toISOString().split('T')[0]

    return (
        <div className="space-y-5">
            <p className="text-sm font-medium text-charcoal">{t('plan.step2.title')}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                    <label className="block text-xs text-stone mb-2 flex items-center gap-1.5">
                        <Calendar size={12} />
                        {t('plan.step2.startLabel')}
                    </label>
                    <input
                        type="date"
                        value={startDate}
                        min={today}
                        onChange={e => onChangeStart(e.target.value)}
                        className="w-full px-4 py-3 rounded-xl border border-museum-border bg-white text-charcoal text-sm outline-none focus:border-gold/60 transition-colors"
                    />
                </div>
                <div>
                    <label className="block text-xs text-stone mb-2 flex items-center gap-1.5">
                        <Calendar size={12} />
                        {t('plan.step2.endLabel')}
                    </label>
                    <input
                        type="date"
                        value={endDate}
                        min={startDate || today}
                        onChange={e => onChangeEnd(e.target.value)}
                        className="w-full px-4 py-3 rounded-xl border border-museum-border bg-white text-charcoal text-sm outline-none focus:border-gold/60 transition-colors"
                    />
                </div>
            </div>
        </div>
    )
}

// ─── Step 3: Interests ─────────────────────────────────

function Step3({
    selected,
    onToggle,
}: {
    selected: string[]
    onToggle: (v: string) => void
}) {
    const { t } = useTranslation()
    return (
        <div className="space-y-4">
            <div>
                <p className="text-sm font-medium text-charcoal">{t('plan.step3.title')}</p>
                <p className="text-xs text-stone mt-1">{t('plan.step3.subtitle')}</p>
            </div>
            <div className="flex flex-wrap gap-2">
                {INTEREST_KEYS.map(key => {
                    const label = t(`interests.${key}`)
                    const active = selected.includes(key)
                    return (
                        <motion.button
                            key={key}
                            onClick={() => onToggle(key)}
                            whileTap={{ scale: 0.96 }}
                            className={`px-4 py-2.5 rounded-full text-sm font-medium border transition-all duration-200 ${active
                                ? 'bg-charcoal text-ivory border-charcoal'
                                : 'bg-white text-charcoal-600 border-museum-border hover:border-charcoal/40'
                                }`}
                        >
                            {active && <Check size={12} className="inline mr-1.5 mb-0.5" />}
                            {label}
                        </motion.button>
                    )
                })}
            </div>
        </div>
    )
}

// ─── Step 4: Travel Group ──────────────────────────────

function Step4({
    selected,
    onSelect,
}: {
    selected: TravelGroup | null
    onSelect: (v: TravelGroup) => void
}) {
    const { t } = useTranslation()
    return (
        <div className="space-y-4">
            <p className="text-sm font-medium text-charcoal">{t('plan.step4.title')}</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {TRAVEL_GROUPS.map(g => {
                    const active = selected === g.value
                    return (
                        <motion.button
                            key={g.value}
                            onClick={() => onSelect(g.value)}
                            whileTap={{ scale: 0.97 }}
                            className={`flex flex-col items-center gap-3 py-6 px-4 rounded-2xl border transition-all duration-200 ${active
                                ? 'bg-charcoal text-ivory border-charcoal'
                                : 'bg-white text-charcoal border-museum-border hover:border-charcoal/30 hover:bg-ivory'
                                }`}
                        >
                            <span className="text-2xl">{g.emoji}</span>
                            <span className="text-sm font-medium capitalize">
                                {t(`plan.step4.${g.value}`)}
                            </span>
                        </motion.button>
                    )
                })}
            </div>
        </div>
    )
}

// ─── Step 5: Generating + Result ──────────────────────

function Step5({
    isGenerating,
    itinerary,
    error,
}: {
    isGenerating: boolean
    itinerary: Itinerary | null
    error: string | null
}) {
    const { t } = useTranslation()

    if (isGenerating) {
        return (
            <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex flex-col items-center justify-center py-16 text-center"
            >
                <div className="relative mb-6">
                    <div className="w-16 h-16 rounded-full bg-charcoal/8 flex items-center justify-center">
                        <Sparkles size={28} className="text-gold" />
                    </div>
                    <div className="absolute inset-0 rounded-full border-2 border-gold/30 animate-ping" />
                </div>
                <h3 className="font-serif text-xl text-charcoal mb-2">{t('plan.step5.title')}</h3>
                <p className="text-sm text-museum-muted">{t('plan.step5.subtitle')}</p>
            </motion.div>
        )
    }

    if (error) {
        return (
            <div className="flex flex-col items-center justify-center py-12 text-center">
                <AlertCircle size={40} className="text-stone mb-4" />
                <h3 className="font-serif text-lg text-charcoal mb-2">{t('common.error')}</h3>
                <p className="text-sm text-museum-muted max-w-sm">{error}</p>
            </div>
        )
    }

    if (!itinerary) return null

    return (
        <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
        >
            <div className="text-center mb-6">
                <p className="section-label mb-2">{t('itinerary.title')}</p>
                <h3 className="font-serif text-2xl text-charcoal">{itinerary.title}</h3>
                {itinerary.summary && (
                    <p className="text-sm text-museum-muted mt-2 max-w-md mx-auto">{itinerary.summary}</p>
                )}
            </div>

            {itinerary.days.map(day => (
                <div key={day.dayNumber} className="card rounded-2xl p-5">
                    <h4 className="font-medium text-charcoal mb-3 flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-charcoal text-ivory text-xs flex items-center justify-center font-serif">
                            {day.dayNumber}
                        </span>
                        {t('itinerary.day', { number: day.dayNumber })}
                        {day.date && (
                            <span className="text-xs text-stone font-normal ml-auto">
                                {new Date(day.date).toLocaleDateString()}
                            </span>
                        )}
                    </h4>

                    <div className="space-y-3">
                        {day.items.map(item => (
                            <div key={item.id} className="flex items-start gap-3">
                                <div className="flex-shrink-0 mt-0.5">
                                    {item.type === 'museum' ? (
                                        <div className="w-8 h-8 rounded-lg bg-gold/10 flex items-center justify-center">
                                            <span className="text-sm">🏛️</span>
                                        </div>
                                    ) : item.type === 'transit' ? (
                                        <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center">
                                            <Navigation size={14} className="text-blue-400" />
                                        </div>
                                    ) : item.type === 'meal' ? (
                                        <div className="w-8 h-8 rounded-lg bg-orange-50 flex items-center justify-center">
                                            <span className="text-sm">🍽️</span>
                                        </div>
                                    ) : (
                                        <div className="w-8 h-8 rounded-lg bg-museum-border flex items-center justify-center">
                                            <Clock size={12} className="text-stone" />
                                        </div>
                                    )}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-baseline justify-between gap-2">
                                        <p className="text-sm font-medium text-charcoal truncate">
                                            {item.museum?.name || item.type}
                                        </p>
                                        <span className="text-xs text-stone flex-shrink-0">
                                            {item.startTime}
                                            {item.endTime && ` – ${item.endTime}`}
                                        </span>
                                    </div>
                                    {item.notes && (
                                        <p className="text-xs text-museum-muted mt-0.5">{item.notes}</p>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            ))}
        </motion.div>
    )
}

// ─── Main Page ─────────────────────────────────────────

export default function TripPlannerPage() {
    const { t, i18n } = useTranslation()
    const navigate = useNavigate()
    const [searchParams] = useSearchParams()

    const [step, setStep] = useState(1)
    const [direction, setDirection] = useState<1 | -1>(1)

    // Form state
    const [destination, setDestination] = useState(searchParams.get('destination') || '')
    const [selectedLocation, setSelectedLocation] = useState<LocationSearchResult | null>(null)
    const [startDate, setStartDate] = useState('')
    const [endDate, setEndDate] = useState('')
    const [interests, setInterests] = useState<string[]>([])
    const [travelGroup, setTravelGroup] = useState<TravelGroup | null>(null)

    // Generation state
    const [isGenerating, setIsGenerating] = useState(false)
    const [itinerary, setItinerary] = useState<Itinerary | null>(null)
    const [genError, setGenError] = useState<string | null>(null)

    const handleLocationSelect = (r: LocationSearchResult) => {
        setSelectedLocation(r)
        setDestination(r.city || r.name)
    }

    const handleLocationClear = () => {
        setSelectedLocation(null)
        setDestination('')
    }

    const toggleInterest = (key: string) => {
        setInterests(prev => prev.includes(key) ? prev.filter(i => i !== key) : [...prev, key])
    }

    const canProceed = () => {
        if (step === 1) return selectedLocation !== null
        if (step === 2) return true // dates are optional
        if (step === 3) return interests.length > 0
        if (step === 4) return travelGroup !== null
        return false
    }

    const go = (delta: 1 | -1) => {
        setDirection(delta)
        setStep(prev => prev + delta)
    }

    const generate = async () => {
        if (!travelGroup) return
        setIsGenerating(true)
        setGenError(null)
        setStep(5)

        const prefs: TripPreferences = {
            destination: destination.trim(),
            destinationLocation: selectedLocation ? {
                type: 'destination',
                latitude: selectedLocation.latitude,
                longitude: selectedLocation.longitude,
                city: selectedLocation.city,
                country: selectedLocation.country,
                address: selectedLocation.address,
            } : undefined,
            startDate: startDate || undefined,
            endDate: endDate || undefined,
            interests,
            travelGroup,
            language: i18n.language,
        }

        try {
            const trip = await tripService.createTrip(prefs)
            const result = await tripService.generateItinerary(trip.id, i18n.language)
            setItinerary(result)
        } catch (err) {
            const e = err as { message?: string }
            setGenError(e.message || 'Failed to generate itinerary. Is the backend running?')
        } finally {
            setIsGenerating(false)
        }
    }

    // Step variants based on direction
    const variants = direction === 1 ? stepForward : {
        initial: { opacity: 0, x: -30 },
        animate: { opacity: 1, x: 0, transition: { duration: 0.3, ease: [0.16, 1, 0.3, 1] } },
        exit: { opacity: 0, x: 30, transition: { duration: 0.2 } },
    }

    return (
        <motion.div {...pageTransition} className="min-h-screen bg-museum-bg pt-20">
            {/* Page header */}
            <div className="bg-charcoal-950 py-14">
                <div className="section-container text-center">
                    <p className="section-label text-stone mb-3">{t('nav.plan')}</p>
                    <h1 className="font-serif text-4xl lg:text-5xl font-light text-ivory mb-3">
                        {t('plan.title')}
                    </h1>
                    <p className="text-white/50 text-sm max-w-md mx-auto">{t('plan.subtitle')}</p>
                </div>
            </div>

            {/* Wizard card */}
            <div className="section-container py-12">
                <div className="max-w-xl mx-auto">
                    {/* Step indicator */}
                    <StepIndicator current={step} />

                    {/* Animated step content */}
                    <div className="bg-white rounded-3xl border border-museum-border shadow-card p-8 min-h-[340px] overflow-hidden">
                        <AnimatePresence mode="wait" initial={false}>
                            <motion.div
                                key={step}
                                variants={variants}
                                initial="initial"
                                animate="animate"
                                exit="exit"
                            >
                                {step === 1 && (
                                    <DestinationSearchStep
                                        selected={selectedLocation}
                                        onSelect={handleLocationSelect}
                                        onClear={handleLocationClear}
                                    />
                                )}
                                {step === 2 && (
                                    <Step2
                                        startDate={startDate}
                                        endDate={endDate}
                                        onChangeStart={setStartDate}
                                        onChangeEnd={setEndDate}
                                    />
                                )}
                                {step === 3 && (
                                    <Step3 selected={interests} onToggle={toggleInterest} />
                                )}
                                {step === 4 && (
                                    <Step4 selected={travelGroup} onSelect={setTravelGroup} />
                                )}
                                {step === 5 && (
                                    <Step5
                                        isGenerating={isGenerating}
                                        itinerary={itinerary}
                                        error={genError}
                                    />
                                )}
                            </motion.div>
                        </AnimatePresence>
                    </div>

                    {/* Navigation buttons */}
                    {step < 5 && (
                        <div className="flex items-center justify-between mt-6">
                            <button
                                onClick={() => step > 1 ? go(-1) : navigate(-1)}
                                className="btn-ghost flex items-center gap-2"
                            >
                                <ArrowLeft size={16} />
                                {t('plan.back')}
                            </button>

                            {step < 4 ? (
                                <button
                                    onClick={() => go(1)}
                                    disabled={!canProceed()}
                                    className="btn-primary disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    {t('plan.next')}
                                    <ArrowRight size={16} />
                                </button>
                            ) : (
                                <button
                                    onClick={generate}
                                    disabled={!canProceed()}
                                    className="btn-gold disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    <Sparkles size={16} />
                                    {t('plan.generate')}
                                </button>
                            )}
                        </div>
                    )}

                    {/* Post-generation actions */}
                    {step === 5 && !isGenerating && (
                        <div className="flex items-center justify-between mt-6">
                            <button
                                onClick={() => { setStep(1); setItinerary(null); setGenError(null); setSelectedLocation(null); setDestination('') }}
                                className="btn-ghost flex items-center gap-2"
                            >
                                <ArrowLeft size={16} />
                                Start Over
                            </button>
                            {itinerary && (
                                <button
                                    onClick={() => navigate('/chat')}
                                    className="btn-secondary flex items-center gap-2"
                                >
                                    Refine with MUSE
                                    <ArrowRight size={16} />
                                </button>
                            )}
                            {genError && (
                                <button
                                    onClick={generate}
                                    className="btn-primary flex items-center gap-2"
                                >
                                    <Loader2 size={14} />
                                    {t('common.retry')}
                                </button>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </motion.div>
    )
}
