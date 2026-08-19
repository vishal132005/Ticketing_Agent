import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Search, X } from 'lucide-react'
import { museumService } from '@/services/museumService'
import { pageTransition, staggerContainer, staggerItem } from '@/animations/variants'
import MuseumCard from '@/components/museum/MuseumCard'

function useDebounce<T>(value: T, delay: number): T {
    const [debounced, setDebounced] = useState(value)
    useEffect(() => {
        const id = setTimeout(() => setDebounced(value), delay)
        return () => clearTimeout(id)
    }, [value, delay])
    return debounced
}

const INTERESTS = ['History', 'Art', 'Science', 'Architecture', 'Culture', 'Archaeology', 'Natural History', 'Modern Art']

export default function ExplorePage() {
    const { t } = useTranslation()
    const [query, setQuery] = useState('')
    const [activeInterests, setActiveInterests] = useState<string[]>([])
    const debouncedQuery = query

    const { data: museums, isLoading, error } = useQuery({
        queryKey: ['museums', 'search', debouncedQuery],
        queryFn: () => museumService.search({ query: debouncedQuery || 'museum india', limit: 12 }),
        enabled: true,
        staleTime: 5 * 60 * 1000,
    })

    const toggleInterest = (interest: string) => {
        setActiveInterests(prev =>
            prev.includes(interest) ? prev.filter(i => i !== interest) : [...prev, interest]
        )
    }

    return (
        <motion.div {...pageTransition} className="min-h-screen bg-museum-bg pt-20">
            {/* Header */}
            <div className="bg-charcoal-950 py-16">
                <div className="section-container text-center">
                    <p className="section-label text-stone mb-4">{t('explore.title')}</p>
                    <h1 className="font-serif text-4xl lg:text-5xl font-light text-ivory mb-4">
                        Discover Something New
                    </h1>
                    <p className="text-white/50 max-w-md mx-auto">{t('explore.subtitle')}</p>
                </div>
            </div>

            <div className="section-container py-10">
                {/* Search */}
                <div className="relative max-w-2xl mx-auto mb-8">
                    <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-stone pointer-events-none" />
                    <input
                        type="search"
                        value={query}
                        onChange={e => setQuery(e.target.value)}
                        placeholder={t('explore.searchPlaceholder')}
                        className="w-full pl-12 pr-4 py-4 rounded-2xl border border-museum-border bg-white text-charcoal text-sm outline-none focus:border-gold/50 transition-colors shadow-card"
                        aria-label={t('explore.searchPlaceholder')}
                    />
                    {query && (
                        <button onClick={() => setQuery('')} className="absolute right-4 top-1/2 -translate-y-1/2 text-stone hover:text-charcoal">
                            <X size={16} />
                        </button>
                    )}
                </div>

                {/* Interest filters */}
                <div className="flex flex-wrap gap-2 justify-center mb-10">
                    {INTERESTS.map(interest => (
                        <button
                            key={interest}
                            onClick={() => toggleInterest(interest)}
                            className={`px-4 py-2 rounded-full text-sm font-medium border transition-all duration-200
                ${activeInterests.includes(interest)
                                    ? 'bg-charcoal text-ivory border-charcoal'
                                    : 'bg-white text-charcoal-600 border-museum-border hover:border-charcoal-300'
                                }`}
                        >
                            {interest}
                        </button>
                    ))}
                </div>

                {/* Results */}
                {isLoading && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                        {[...Array(6)].map((_, i) => <MuseumCardSkeleton key={i} />)}
                    </div>
                )}

                {error && (
                    <ErrorState
                        title={t('common.error')}
                        message={(error as { message?: string }).message || 'Failed to load museums.'}
                        hint="The museum service may not be configured. Please add your Google Maps API key."
                        onRetry={() => { }}
                    />
                )}

                {museums && museums.length === 0 && (
                    <EmptyState
                        title={t('explore.noResults')}
                        message={t('explore.noResultsHint')}
                    />
                )}

                {museums && museums.length > 0 && (
                    <motion.div
                        variants={staggerContainer}
                        initial="hidden"
                        animate="visible"
                        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
                    >
                        {museums.map((museum, i) => (
                            <motion.div key={museum.id} variants={staggerItem} custom={i}>
                                <MuseumCard museum={museum} />
                            </motion.div>
                        ))}
                    </motion.div>
                )}
            </div>
        </motion.div>
    )
}

function MuseumCardSkeleton() {
    return (
        <div className="card rounded-card overflow-hidden">
            <div className="skeleton h-52 w-full" />
            <div className="p-5 space-y-3">
                <div className="skeleton h-5 w-3/4 rounded" />
                <div className="skeleton h-4 w-1/2 rounded" />
                <div className="flex gap-2">
                    <div className="skeleton h-6 w-16 rounded-full" />
                    <div className="skeleton h-6 w-16 rounded-full" />
                </div>
            </div>
        </div>
    )
}

function ErrorState({ title, message, hint, onRetry }: {
    title: string; message: string; hint?: string; onRetry: () => void
}) {
    const { t } = useTranslation()
    return (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="text-center py-20">
            <div className="text-4xl mb-4">⚠️</div>
            <h3 className="font-serif text-xl text-charcoal mb-2">{title}</h3>
            <p className="text-museum-muted text-sm mb-2">{message}</p>
            {hint && <p className="text-xs text-stone mb-6">{hint}</p>}
            <button onClick={onRetry} className="btn-secondary">{t('common.retry')}</button>
        </motion.div>
    )
}

function EmptyState({ title, message }: { title: string; message: string }) {
    return (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="text-center py-20">
            <div className="text-4xl mb-4">🏛️</div>
            <h3 className="font-serif text-xl text-charcoal mb-2">{title}</h3>
            <p className="text-museum-muted text-sm">{message}</p>
        </motion.div>
    )
}
