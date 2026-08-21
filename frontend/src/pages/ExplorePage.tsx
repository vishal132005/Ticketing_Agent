import { useState, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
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

const DEFAULT_EXPLORE_QUERY = 'Nagpur'

const INTERESTS = ['History', 'Art', 'Science', 'Architecture', 'Culture', 'Archaeology', 'Natural History', 'Modern Art']

export default function ExplorePage() {
    const { t } = useTranslation()
    const [searchParams, setSearchParams] = useSearchParams()
    const urlQuery = searchParams.get('q') || ''

    // Input state initialized from URL query if present
    const [query, setQuery] = useState(urlQuery)
    const [activeInterests, setActiveInterests] = useState<string[]>([])

    // Synchronize query input if URL changes externally
    useEffect(() => {
        if (urlQuery && urlQuery !== query) {
            setQuery(urlQuery)
        }
    }, [urlQuery])

    const debouncedQuery = useDebounce(query, 400)

    // Precedence: explicit user query > explicit URL query > default Nagpur
    const activeSearchQuery = debouncedQuery.trim() || urlQuery.trim() || DEFAULT_EXPLORE_QUERY
    const isDefaultQuery = !debouncedQuery.trim() && !urlQuery.trim()

    const { data: museums, isLoading, error, refetch } = useQuery({
        queryKey: ['museums', 'search', activeSearchQuery],
        queryFn: () => museumService.search({ query: activeSearchQuery, limit: 12 }),
        staleTime: 5 * 60 * 1000,
    })

    const handleClear = () => {
        setQuery('')
        if (searchParams.has('q')) {
            const nextParams = new URLSearchParams(searchParams)
            nextParams.delete('q')
            setSearchParams(nextParams, { replace: true })
        }
    }

    const toggleInterest = (interest: string) => {
        setActiveInterests(prev =>
            prev.includes(interest) ? prev.filter(i => i !== interest) : [...prev, interest]
        )
    }

    const displayedMuseums = museums ? museums.filter(museum => {
        if (activeInterests.length === 0) return true
        const cats = (museum.categories || []).map(c => c.toLowerCase())
        return activeInterests.some(interest => {
            const iLower = interest.toLowerCase()
            return cats.some(c => c.includes(iLower)) ||
                (museum.name && museum.name.toLowerCase().includes(iLower)) ||
                (museum.shortDescription && museum.shortDescription.toLowerCase().includes(iLower)) ||
                (museum.description && museum.description.toLowerCase().includes(iLower))
        })
    }) : []

    return (
        <motion.div {...pageTransition} className="min-h-screen bg-museum-bg pt-20">
            {/* Header */}
            <div className="bg-charcoal-950 py-16">
                <div className="section-container text-center">
                    <p className="section-label text-stone mb-4">{t('explore.title')}</p>
                    <h1 className="font-serif text-4xl lg:text-5xl font-light text-ivory mb-4">
                        {isDefaultQuery ? "Discover Nagpur's Museums" : `Explore Museums in ${debouncedQuery.trim() || urlQuery.trim()}`}
                    </h1>
                    <p className="text-white/50 max-w-md mx-auto">
                        {isDefaultQuery
                            ? "Explore top-rated museums, galleries, and heritage science centres in Nagpur."
                            : t('explore.subtitle')}
                    </p>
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
                        placeholder={t('explore.searchPlaceholder') || "Search museums or destinations..."}
                        className="w-full pl-12 pr-4 py-4 rounded-2xl border border-museum-border bg-white text-charcoal text-sm outline-none focus:border-gold/50 transition-colors shadow-card"
                        aria-label={t('explore.searchPlaceholder') || "Search museums or destinations..."}
                    />
                    {query && (
                        <button
                            onClick={handleClear}
                            className="absolute right-4 top-1/2 -translate-y-1/2 text-stone hover:text-charcoal"
                            aria-label="Clear search"
                        >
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
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        {[...Array(6)].map((_, i) => <MuseumCardSkeleton key={i} />)}
                    </div>
                )}

                {error && !isLoading && (
                    <ErrorState
                        title={t('common.error') || "Error"}
                        message={(error as { message?: string }).message || 'Unable to load museums right now.'}
                        onRetry={() => refetch()}
                    />
                )}

                {!isLoading && !error && displayedMuseums.length === 0 && (
                    <EmptyState
                        title={t('explore.noResults') || "No museums found"}
                        message={isDefaultQuery ? "No museums found in Nagpur. Try searching for another destination." : (t('explore.noResultsHint') || `No museums found matching "${debouncedQuery.trim() || urlQuery.trim()}".`)}
                    />
                )}

                {!isLoading && !error && displayedMuseums.length > 0 && (
                    <motion.div
                        variants={staggerContainer}
                        initial="hidden"
                        animate="visible"
                        className="grid grid-cols-1 md:grid-cols-2 gap-8"
                    >
                        {displayedMuseums.map((museum, i) => (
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
            <div className="skeleton aspect-[16/10] w-full bg-charcoal-100" />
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

function ErrorState({ title, message, onRetry }: {
    title: string; message: string; onRetry: () => void
}) {
    const { t } = useTranslation()
    return (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="text-center py-20">
            <div className="text-4xl mb-4">⚠️</div>
            <h3 className="font-serif text-xl text-charcoal mb-2">{title}</h3>
            <p className="text-museum-muted text-sm mb-6">{message}</p>
            <button onClick={onRetry} className="btn-secondary">{t('common.retry') || "Retry"}</button>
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
