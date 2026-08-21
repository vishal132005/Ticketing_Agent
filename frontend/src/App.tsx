import { Suspense, lazy, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom'
import { AnimatePresence } from 'framer-motion'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider } from '@/contexts/AuthContext'
import { LocationProvider } from '@/contexts/LocationContext'
import Navbar from '@/components/layout/Navbar'
import AuthModalRoot from '@/components/auth/AuthModalRoot'
import { SUPPORTED_LANGUAGES } from '@/lib/languages'

// ─── Language Manager ──────────────────────────────────
function LanguageManager() {
    const { i18n } = useTranslation()

    useEffect(() => {
        const langDef = SUPPORTED_LANGUAGES.find(l => l.code === i18n.language)
        if (langDef) {
            document.documentElement.dir = langDef.dir
            document.documentElement.lang = langDef.code
        } else {
            document.documentElement.dir = 'ltr'
            document.documentElement.lang = 'en'
        }
    }, [i18n.language])

    return null
}

// ─── Lazy-loaded pages ─────────────────────────────────
const HomePage = lazy(() => import('@/pages/HomePage'))
const ExplorePage = lazy(() => import('@/pages/ExplorePage'))
const NearbyPage = lazy(() => import('@/pages/NearbyPage'))
const ChatPage = lazy(() => import('@/pages/ChatPage'))
const TripPlannerPage = lazy(() => import('@/pages/TripPlannerPage'))
const MuseumDetailPage = lazy(() => import('@/pages/MuseumDetailPage'))
const BookingsPage = lazy(() => import('@/pages/BookingsPage'))
const AdminDashboardPage = lazy(() => import('@/pages/AdminDashboardPage'))

// ─── Query client ──────────────────────────────────────
const queryClient = new QueryClient({
    defaultOptions: {
        queries: {
            retry: 1,
            staleTime: 5 * 60 * 1000, // 5 minutes
        },
    },
})

// ─── Page fallback ─────────────────────────────────────
function PageFallback() {
    return (
        <div className="min-h-screen bg-museum-bg flex items-center justify-center">
            <div className="flex items-center gap-3 text-museum-muted text-sm">
                <div className="w-4 h-4 border-2 border-gold border-t-transparent rounded-full animate-spin" />
                Loading…
            </div>
        </div>
    )
}

// ─── Animated routes (requires location from router) ───
function AnimatedRoutes() {
    const location = useLocation()

    return (
        <AnimatePresence mode="wait" initial={false}>
            <Routes location={location} key={location.pathname}>
                <Route path="/" element={<HomePage />} />
                <Route path="/explore" element={<ExplorePage />} />
                <Route path="/nearby" element={<NearbyPage />} />
                <Route path="/chat" element={<ChatPage />} />
                <Route path="/plan" element={<TripPlannerPage />} />
                <Route path="/museums/:id" element={<MuseumDetailPage />} />
                <Route path="/bookings" element={<BookingsPage />} />
                <Route path="/tickets" element={<BookingsPage />} />
                <Route path="/admin" element={<AdminDashboardPage />} />
                {/* 404 fallback */}
                <Route
                    path="*"
                    element={
                        <div className="min-h-screen bg-museum-bg flex flex-col items-center justify-center pt-20 text-center px-4">
                            <p className="section-label mb-4">404</p>
                            <h1 className="font-serif text-4xl text-charcoal mb-4">Page not found</h1>
                            <a href="/" className="btn-primary">Go Home</a>
                        </div>
                    }
                />
            </Routes>
        </AnimatePresence>
    )
}

// ─── Root App ──────────────────────────────────────────
export default function App() {
    return (
        <QueryClientProvider client={queryClient}>
            <AuthProvider>
                <LocationProvider>
                    <BrowserRouter>
                        <LanguageManager />
                        <Navbar />
                        {/* Auth modal — mounted at root so it's accessible everywhere */}
                        <AuthModalRoot />
                        <Suspense fallback={<PageFallback />}>
                            <AnimatedRoutes />
                        </Suspense>
                    </BrowserRouter>
                </LocationProvider>
            </AuthProvider>
        </QueryClientProvider>
    )
}
