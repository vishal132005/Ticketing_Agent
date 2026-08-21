import { useState, useRef, useEffect, useCallback } from 'react'
import { useSearchParams, useNavigate, Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { motion, AnimatePresence } from 'framer-motion'
import ReactMarkdown from 'react-markdown'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
    Send,
    Plus,
    Check,
    Loader2,
    Calendar,
    Clock,
    Users,
    ChevronDown,
    ChevronUp,
    ArrowRight,
    ExternalLink,
    Sparkles,
    MessageSquare,
    PanelLeftClose,
    PanelLeftOpen,
    CreditCard,
    AlertCircle,
    QrCode,
    Receipt as ReceiptIcon,
} from 'lucide-react'
import { chatService } from '@/services/chatService'
import { museumService } from '@/services/museumService'
import { bookingService } from '@/services/bookingService'
import { paymentService } from '@/services/paymentService'
import type { ChatMessage, AIResponse, ToolCall, Museum, BookingSummary, ChatSession, PaymentVerifyResponse, Ticket } from '@/types'
import { chatMessage, pageTransition } from '@/animations/variants'
import { useLocation as useLocationCtx } from '@/contexts/LocationContext'
import { useAuth } from '@/contexts/AuthContext'
import MuseumCard from '@/components/museum/MuseumCard'
import { TripExtrasCard } from '@/components/chat/TripExtras'
import { TicketReceiptModal } from '@/components/booking/TicketReceiptModal'

// ─── Types ─────────────────────────────────────────────

type ThinkingStatus = 'thinking' | 'searching_museums' | 'checking_details' | 'planning_route' | 'creating_itinerary'

// ─── Static data ───────────────────────────────────────

const GENERAL_SUGGESTIONS = [
    { key: 'chat.suggestions.history', label: 'History Museums', emoji: '🏺', prompt: 'Show me the best history museums in India' },
    { key: 'chat.suggestions.art', label: 'Art Galleries', emoji: '🎨', prompt: 'Recommend top art galleries near me' },
    { key: 'chat.suggestions.science', label: 'Science Centres', emoji: '🔬', prompt: 'Find interactive science museums and planetariums' },
    { key: 'chat.suggestions.family', label: 'Family Friendly', emoji: '👨‍👩‍👧‍👦', prompt: 'Which museums are best for a family visit with children?' },
    { key: 'chat.suggestions.architecture', label: 'Heritage & Palaces', emoji: '🏛️', prompt: 'Discover royal palaces and heritage museum forts' },
    { key: 'chat.suggestions.culture', label: 'Cultural Exhibits', emoji: '🎭', prompt: 'Tell me about cultural and tribal museums in India' },
]

// ─── Utility ────────────────────────────────────

function formatDisplayDate(dateStr?: string): string {
    if (!dateStr) return ''
    try {
        const [year, month, day] = dateStr.split('-').map(Number)
        if (!year || !month || !day) return dateStr
        const d = new Date(Date.UTC(year, month - 1, day, 12, 0, 0))
        return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(d)
    } catch {
        return dateStr
    }
}

function formatRelativeTime(dateStr?: string | null): string {
    if (!dateStr) return ''
    try {
        const date = new Date(dateStr)
        const now = new Date()
        const diffMs = now.getTime() - date.getTime()
        const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))
        if (diffDays === 0) return 'Today'
        if (diffDays === 1) return 'Yesterday'
        if (diffDays < 7) return `${diffDays} days ago`
        return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
    } catch {
        return ''
    }
}

// ─── Small Components ────────────────────────────────────

function MuseAvatar() {
    return (
        <div className="w-8 h-8 rounded-full bg-charcoal flex-shrink-0 flex items-center justify-center mt-0.5 shadow-xs">
            <span className="text-white text-xs font-serif font-light">M</span>
        </div>
    )
}

function ThinkingIndicator({ status }: { status: ThinkingStatus }) {
    const { t } = useTranslation()
    const labels: Record<ThinkingStatus, string> = {
        thinking: t('chat.thinking', 'MUSE is thinking...'),
        searching_museums: t('chat.findingMuseums', 'Discovering real museums...'),
        checking_details: t('chat.checkingDetails', 'Checking tickets & opening hours...'),
        planning_route: t('chat.planningRoute', 'Calculating travel route...'),
        creating_itinerary: t('chat.creatingItinerary', 'Creating structured itinerary...'),
    }

    return (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex items-start gap-3">
            <MuseAvatar />
            <div className="bg-white border border-museum-border rounded-2xl rounded-tl-none px-4 py-3 shadow-xs">
                <div className="flex items-center gap-2.5 text-sm text-museum-muted">
                    <Loader2 size={15} className="animate-spin text-gold" />
                    <span className="font-medium text-xs">{labels[status]}</span>
                </div>
            </div>
        </motion.div>
    )
}

function ToolActivityCollapsible({ toolCalls }: { toolCalls: ToolCall[] }) {
    const [expanded, setExpanded] = useState(false)
    if (!toolCalls || toolCalls.length === 0) return null
    const doneCount = toolCalls.filter(tc => tc.status === 'done').length
    const isRunning = toolCalls.some(tc => tc.status === 'running' || tc.status === 'pending')

    return (
        <div className="rounded-xl border border-museum-border/80 bg-museum-bg/60 p-2.5 text-xs text-stone mb-2">
            <button type="button" onClick={() => setExpanded(prev => !prev)} className="flex items-center justify-between w-full text-left font-medium text-charcoal-600 hover:text-charcoal transition-colors">
                <div className="flex items-center gap-1.5">
                    <Sparkles size={12} className="text-gold" />
                    <span>{isRunning ? 'MUSE is checking data...' : `MUSE completed ${doneCount} step${doneCount !== 1 ? 's' : ''}`}</span>
                </div>
                <div className="flex items-center gap-1 text-[11px] text-stone">
                    <span>{expanded ? 'Hide' : 'Details'}</span>
                    {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                </div>
            </button>
            {expanded && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="mt-2.5 pt-2 border-t border-museum-border/60 space-y-1.5">
                    {toolCalls.map(tc => (
                        <div key={tc.id} className="flex items-center gap-2 text-[11px]">
                            {tc.status === 'done' ? (
                                <Check size={12} className="text-green-600 flex-shrink-0" />
                            ) : (
                                <div className="w-2.5 h-2.5 border-2 border-gold border-t-transparent rounded-full animate-spin flex-shrink-0" />
                            )}
                            <span className={tc.status === 'done' ? 'text-charcoal-700' : 'text-stone'}>
                                {tc.name.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())}
                            </span>
                        </div>
                    ))}
                </motion.div>
            )}
        </div>
    )
}

// ─── Booking Cards ───────────────────────────────────────

/**
 * Pre-payment Quote / Confirmation draft Card
 */
function BookingConfirmationCard({
    booking,
    onConfirm,
}: {
    booking: BookingSummary
    onConfirm: (pendingId?: string) => void
}) {
    const formattedDate = booking.displayDate || formatDisplayDate(booking.date)
    return (
        <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="bg-white border border-gold/40 rounded-2xl p-5 shadow-xs space-y-4 my-2 max-w-md">
            <div className="flex items-start justify-between border-b border-museum-border pb-3">
                <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-gold/10 flex items-center justify-center text-gold">🎟️</div>
                    <div>
                        <h4 className="font-serif text-sm font-semibold text-charcoal">Booking Summary</h4>
                        <p className="text-xs text-stone truncate max-w-[200px]">{booking.museumName || 'Museum Ticket'}</p>
                    </div>
                </div>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-gold/10 text-gold-700">Ready to Confirm</span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="bg-museum-bg p-2.5 rounded-xl flex items-start gap-2">
                    <Calendar size={14} className="text-gold mt-0.5 flex-shrink-0" />
                    <div><span className="text-stone block text-[10px]">Date</span><span className="font-medium text-charcoal">{formattedDate || booking.date}</span></div>
                </div>
                <div className="bg-museum-bg p-2.5 rounded-xl flex items-start gap-2">
                    <Clock size={14} className="text-gold mt-0.5 flex-shrink-0" />
                    <div><span className="text-stone block text-[10px]">Time</span><span className="font-medium text-charcoal">{booking.time || '10:00 AM'}</span></div>
                </div>
                <div className="bg-museum-bg p-2.5 rounded-xl flex items-start gap-2">
                    <Users size={14} className="text-gold mt-0.5 flex-shrink-0" />
                    <div><span className="text-stone block text-[10px]">Visitors</span><span className="font-medium text-charcoal">{booking.ticketCount} × {booking.ticketType || 'Adult'}</span></div>
                </div>
                <div className="bg-museum-bg p-2.5 rounded-xl flex items-start gap-2">
                    <span className="text-gold font-serif text-xs font-bold mt-0.5 flex-shrink-0">₹</span>
                    <div><span className="text-stone block text-[10px]">Rate</span><span className="font-medium text-charcoal">{booking.pricePerTicket === 0 ? 'Free' : `₹${booking.pricePerTicket || 50}`} / ticket</span></div>
                </div>
            </div>

            <div className="border-t border-dashed border-museum-border pt-3 flex items-center justify-between">
                <span className="text-xs text-stone font-medium">Total Amount</span>
                <span className="font-serif text-base font-bold text-charcoal">
                    {booking.totalAmount === 0 ? 'Free Entry' : `₹${booking.totalAmount}`}
                </span>
            </div>

            <button
                type="button"
                onClick={() => onConfirm(booking.pendingConfirmationId)}
                className="w-full btn-gold py-2.5 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 shadow-xs hover:shadow-sm"
            >
                Confirm Booking <ArrowRight size={13} />
            </button>
        </motion.div>
    )
}

/**
 * Pending Payment Card (booking created in DB with status = pending_payment)
 */
function PendingPaymentCard({ booking }: { booking: BookingSummary }) {
    const queryClient = useQueryClient()
    const [isPaying, setIsPaying] = useState(false)
    const [paymentError, setPaymentError] = useState<string | null>(null)
    const [showModal, setShowModal] = useState(false)
    const [verifiedResult, setVerifiedResult] = useState<PaymentVerifyResponse | null>(null)
    const formattedDate = booking.displayDate || formatDisplayDate(booking.date)

    const handleContinuePayment = async () => {
        if (!booking.bookingId) return
        setIsPaying(true)
        setPaymentError(null)

        await paymentService.openCheckout({
            bookingId: booking.bookingId,
            museumName: booking.museumName,
            onSuccess: (result) => {
                setIsPaying(false)
                setVerifiedResult(result)
                setShowModal(true)
                queryClient.invalidateQueries({ queryKey: ['booking', booking.bookingId] })
                queryClient.invalidateQueries({ queryKey: ['bookings'] })
                queryClient.invalidateQueries({ queryKey: ['chat-sessions'] })
            },
            onFailure: (err) => {
                setIsPaying(false)
                setPaymentError(err.message || 'Payment was not completed. Your booking is still pending payment.')
            },
            onDismiss: () => {
                setIsPaying(false)
            },
        })
    }

    return (
        <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="bg-white border border-amber-300/60 rounded-2xl p-5 shadow-xs space-y-4 my-2 max-w-md">
            <div className="flex items-start justify-between border-b border-museum-border pb-3">
                <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-amber-50 flex items-center justify-center text-lg">🎟</div>
                    <div>
                        <h4 className="font-serif text-sm font-semibold text-charcoal">Booking Awaiting Payment</h4>
                        <p className="text-xs text-stone truncate max-w-[200px]">{booking.museumName || 'Museum Ticket'}</p>
                    </div>
                </div>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse inline-block" />
                    Payment pending
                </span>
            </div>

            {booking.bookingReference && (
                <div className="flex items-center justify-between text-xs bg-museum-bg px-3 py-2 rounded-xl">
                    <span className="text-stone text-[11px]">Booking Reference</span>
                    <span className="font-mono font-semibold text-charcoal">{booking.bookingReference}</span>
                </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="bg-museum-bg p-2.5 rounded-xl flex items-start gap-2">
                    <Calendar size={14} className="text-amber-600 mt-0.5 flex-shrink-0" />
                    <div><span className="text-stone block text-[10px]">Date</span><span className="font-medium text-charcoal">{formattedDate || booking.date}</span></div>
                </div>
                <div className="bg-museum-bg p-2.5 rounded-xl flex items-start gap-2">
                    <Clock size={14} className="text-amber-600 mt-0.5 flex-shrink-0" />
                    <div><span className="text-stone block text-[10px]">Time</span><span className="font-medium text-charcoal">{booking.time || '10:00 AM'}</span></div>
                </div>
                <div className="bg-museum-bg p-2.5 rounded-xl flex items-start gap-2">
                    <Users size={14} className="text-amber-600 mt-0.5 flex-shrink-0" />
                    <div><span className="text-stone block text-[10px]">Visitors</span><span className="font-medium text-charcoal">{booking.ticketCount} × {booking.ticketType || 'Adult'}</span></div>
                </div>
                <div className="bg-museum-bg p-2.5 rounded-xl flex items-start gap-2">
                    <span className="text-amber-600 font-serif text-xs font-bold mt-0.5 flex-shrink-0">₹</span>
                    <div><span className="text-stone block text-[10px]">Total</span><span className="font-medium text-charcoal">{booking.totalAmount === 0 ? 'Free' : `₹${booking.totalAmount}`}</span></div>
                </div>
            </div>

            <AnimatePresence>
                {paymentError && (
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="flex flex-col gap-1.5 bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-800">
                        <div className="flex items-center gap-2">
                            <AlertCircle size={14} className="text-red-600 flex-shrink-0" />
                            <span>{paymentError}</span>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            <div className="flex gap-2.5">
                <button
                    type="button"
                    onClick={handleContinuePayment}
                    disabled={isPaying}
                    className="flex-1 bg-amber-500 hover:bg-amber-600 text-white py-2.5 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-colors shadow-xs disabled:opacity-50 cursor-pointer"
                >
                    {isPaying ? (
                        <>
                            <Loader2 size={13} className="animate-spin" />
                            Connecting Razorpay...
                        </>
                    ) : (
                        <>
                            <CreditCard size={13} />
                            {paymentError ? 'Try Again' : 'Continue Payment'}
                        </>
                    )}
                </button>
                {booking.bookingId && (
                    <Link
                        to={`/bookings`}
                        className="px-3 py-2.5 rounded-xl border border-museum-border text-charcoal text-xs font-medium hover:bg-museum-bg transition-colors flex items-center gap-1"
                    >
                        <ExternalLink size={12} />
                        View
                    </Link>
                )}
            </div>

            {showModal && verifiedResult && (
                <TicketReceiptModal
                    isOpen={showModal}
                    onClose={() => setShowModal(false)}
                    booking={verifiedResult.booking}
                    ticket={verifiedResult.ticket}
                    receipt={verifiedResult.receipt}
                />
            )}
        </motion.div>
    )
}

/**
 * Confirmed Booking Card (payment succeeded or free entry)
 */
function ConfirmedBookingCard({
    booking,
    isUsed = false,
    ticket,
}: {
    booking: BookingSummary
    isUsed?: boolean
    ticket?: Ticket | null
}) {
    const [showModal, setShowModal] = useState(false)
    const [modalTab, setModalTab] = useState<'ticket' | 'receipt'>('ticket')
    const formattedDate = booking.displayDate || formatDisplayDate(booking.date)

    const handleOpenModal = (tab: 'ticket' | 'receipt') => {
        setModalTab(tab)
        setShowModal(true)
    }

    return (
        <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="bg-white border border-green-300/60 rounded-2xl p-5 shadow-xs space-y-4 my-2 max-w-md">
            <div className="flex items-start justify-between border-b border-museum-border pb-3">
                <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-green-50 flex items-center justify-center text-lg">🎫</div>
                    <div>
                        <h4 className="font-serif text-sm font-semibold text-charcoal">
                            {isUsed ? 'Booking Completed' : 'Booking Confirmed'}
                        </h4>
                        <p className="text-xs text-stone truncate max-w-[200px]">{booking.museumName || 'Museum Ticket'}</p>
                    </div>
                </div>
                <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full border flex items-center gap-1 ${
                    isUsed ? 'bg-stone-50 text-stone-700 border-stone-200' : 'bg-green-50 text-green-700 border-green-200'
                }`}>
                    <Check size={11} className={isUsed ? 'text-stone-600' : 'text-green-600'} />
                    {isUsed ? 'Used' : 'Confirmed'}
                </span>
            </div>

            {booking.bookingReference && (
                <div className="flex items-center justify-between text-xs bg-museum-bg px-3 py-2 rounded-xl">
                    <span className="text-stone text-[11px]">Booking Reference</span>
                    <span className="font-mono font-semibold text-charcoal">{booking.bookingReference}</span>
                </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="bg-museum-bg p-2.5 rounded-xl flex items-start gap-2">
                    <Calendar size={14} className="text-green-600 mt-0.5 flex-shrink-0" />
                    <div><span className="text-stone block text-[10px]">Date</span><span className="font-medium text-charcoal">{formattedDate || booking.date}</span></div>
                </div>
                <div className="bg-museum-bg p-2.5 rounded-xl flex items-start gap-2">
                    <Clock size={14} className="text-green-600 mt-0.5 flex-shrink-0" />
                    <div><span className="text-stone block text-[10px]">Time</span><span className="font-medium text-charcoal">{booking.time || '10:00 AM'}</span></div>
                </div>
                <div className="bg-museum-bg p-2.5 rounded-xl flex items-start gap-2">
                    <Users size={14} className="text-green-600 mt-0.5 flex-shrink-0" />
                    <div><span className="text-stone block text-[10px]">Visitors</span><span className="font-medium text-charcoal">{booking.ticketCount} × {booking.ticketType || 'Adult'}</span></div>
                </div>
                <div className="bg-museum-bg p-2.5 rounded-xl flex items-start gap-2">
                    <span className="text-green-600 font-serif text-xs font-bold mt-0.5 flex-shrink-0">₹</span>
                    <div><span className="text-stone block text-[10px]">Amount Paid</span><span className="font-medium text-charcoal">{booking.totalAmount === 0 ? 'Free' : `₹${booking.totalAmount}`}</span></div>
                </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
                <button
                    type="button"
                    onClick={() => handleOpenModal('ticket')}
                    className="flex-1 btn-primary py-2.5 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                >
                    <QrCode size={13} />
                    View Ticket
                </button>
                <button
                    type="button"
                    onClick={() => handleOpenModal('receipt')}
                    className="px-3.5 py-2.5 rounded-xl border border-museum-border text-charcoal text-xs font-medium hover:bg-museum-bg transition-colors flex items-center gap-1 cursor-pointer"
                >
                    <ReceiptIcon size={13} />
                    Receipt
                </button>
            </div>

            {showModal && (
                <TicketReceiptModal
                    isOpen={showModal}
                    onClose={() => setShowModal(false)}
                    booking={booking}
                    ticket={ticket || (booking as any).tickets?.[0]}
                    initialTab={modalTab}
                />
            )}
        </motion.div>
    )
}

/**
 * Cancelled Booking Card
 */
function CancelledBookingCard({ booking }: { booking: BookingSummary }) {
    const formattedDate = booking.displayDate || formatDisplayDate(booking.date)

    return (
        <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="bg-white border border-red-200 rounded-2xl p-5 shadow-xs space-y-3 my-2 max-w-md opacity-85">
            <div className="flex items-start justify-between border-b border-museum-border pb-3">
                <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-red-50 flex items-center justify-center text-lg">⚠️</div>
                    <div>
                        <h4 className="font-serif text-sm font-semibold text-charcoal">Booking Cancelled</h4>
                        <p className="text-xs text-stone truncate max-w-[200px]">{booking.museumName || 'Museum Ticket'}</p>
                    </div>
                </div>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">Cancelled</span>
            </div>

            {booking.bookingReference && (
                <p className="text-[10px] text-stone font-mono">Ref: {booking.bookingReference}</p>
            )}

            <p className="text-xs text-stone">
                This booking for {formattedDate || booking.date} was cancelled.
            </p>
        </motion.div>
    )
}

/**
 * Live Reconciled Booking Card Component
 * Re-fetches the booking from DB by bookingId when present.
 * Never uses stale ai_response_json.booking.status as authoritative.
 */
function LiveBookingCard({
    initialBooking,
    onConfirmBooking,
}: {
    initialBooking: BookingSummary
    onConfirmBooking: (pendingId?: string) => void
}) {
    const { user } = useAuth()
    const bookingId = initialBooking.bookingId

    // Re-fetch live booking state from backend DB via TanStack Query
    const { data: liveBooking } = useQuery({
        queryKey: ['booking', bookingId],
        queryFn: () => bookingService.getBookingById(bookingId!),
        enabled: !!bookingId && !!user,
        staleTime: 5000,
    })

    // If there is no bookingId (pre-confirmation quote draft)
    if (!bookingId) {
        if (initialBooking.pendingConfirmationId) {
            return <BookingConfirmationCard booking={initialBooking} onConfirm={onConfirmBooking} />
        }
        return null
    }

    // Reconcile live DB record over historical snapshot
    const liveStatus = liveBooking?.status ?? initialBooking.status ?? 'pending_payment'
    const liveTicket = liveBooking?.tickets?.[0] || liveBooking?.ticket
    const reconciledBooking: BookingSummary = {
        ...initialBooking,
        status: liveStatus,
        bookingReference: liveBooking?.bookingReference || (liveBooking as any)?.booking_reference || initialBooking.bookingReference,
        totalAmount: liveBooking?.amount !== undefined ? Number(liveBooking.amount) : initialBooking.totalAmount,
        currency: liveBooking?.currency || initialBooking.currency || 'INR',
        date: liveBooking?.visitDate || (liveBooking as any)?.visit_date || initialBooking.date,
        time: liveBooking?.visitTime || (liveBooking as any)?.visit_time || initialBooking.time,
        ticketCount: liveBooking?.visitorCount || (liveBooking as any)?.visitor_count || initialBooking.ticketCount,
        ticketType: liveBooking?.ticketType || (liveBooking as any)?.ticket_type || initialBooking.ticketType,
        museumName: liveBooking?.museumName || (liveBooking as any)?.museum_name || initialBooking.museumName,
    }

    switch (liveStatus) {
        case 'pending_payment':
            return <PendingPaymentCard booking={reconciledBooking} />
        case 'confirmed':
            return <ConfirmedBookingCard booking={reconciledBooking} ticket={liveTicket} />
        case 'used':
            return <ConfirmedBookingCard booking={reconciledBooking} isUsed ticket={liveTicket} />
        case 'cancelled':
        case 'refunded':
            return <CancelledBookingCard booking={reconciledBooking} />
        default:
            return <PendingPaymentCard booking={reconciledBooking} />
    }
}

// ─── Message Bubble ──────────────────────────────────────

function MessageBubble({
    msg,
    onActionClick,
    onConfirmBooking,
}: {
    msg: ChatMessage
    onActionClick: (prompt: string) => void
    onConfirmBooking: (pendingId?: string) => void
}) {
    const isUser = msg.role === 'user'
    const aiResponse: AIResponse | undefined = msg.aiResponse
    const booking = aiResponse?.booking

    return (
        <motion.div variants={chatMessage} initial="hidden" animate="visible" layout className={`flex ${isUser ? 'justify-end' : 'items-start gap-3'}`}>
            {!isUser && <MuseAvatar />}
            <div className={`max-w-[88%] sm:max-w-[80%] md:max-w-[72%] space-y-2.5 ${isUser ? '' : ''}`}>
                <div className={`px-4 py-3.5 rounded-2xl text-sm leading-relaxed ${isUser ? 'bg-charcoal text-ivory rounded-tr-xs shadow-xs' : 'bg-white border border-museum-border text-charcoal rounded-tl-xs shadow-xs'}`}>
                    {!isUser && aiResponse?.toolCalls && aiResponse.toolCalls.length > 0 && (
                        <ToolActivityCollapsible toolCalls={aiResponse.toolCalls} />
                    )}
                    {isUser ? (
                        <p className="whitespace-pre-wrap">{msg.content}</p>
                    ) : (
                        <div className="prose prose-sm max-w-none text-charcoal space-y-2 font-normal">
                            <ReactMarkdown components={{
                                p: ({ children }) => <p className="mb-2 last:mb-0 leading-relaxed text-charcoal-800">{children}</p>,
                                strong: ({ children }) => <strong className="font-semibold text-charcoal-950">{children}</strong>,
                                em: ({ children }) => <em className="italic text-charcoal-700">{children}</em>,
                                ul: ({ children }) => <ul className="list-disc ml-4 my-2 space-y-1 text-charcoal-700">{children}</ul>,
                                ol: ({ children }) => <ol className="list-decimal ml-4 my-2 space-y-1 text-charcoal-700">{children}</ol>,
                                li: ({ children }) => <li className="leading-relaxed">{children}</li>,
                                a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer" className="text-gold underline hover:text-gold-dark">{children}</a>,
                            }}>
                                {msg.content}
                            </ReactMarkdown>
                        </div>
                    )}
                </div>

                {/* Live Reconciled Booking Card */}
                {!isUser && booking && (
                    <LiveBookingCard
                        initialBooking={booking}
                        onConfirmBooking={onConfirmBooking}
                    />
                )}

                {/* Trip Extras (Weather & Nearby Cafes/Restaurants from MCP) */}
                {!isUser && aiResponse?.tripExtras && (
                    <TripExtrasCard extras={aiResponse.tripExtras} />
                )}

                {/* Museum Cards */}
                {!isUser && aiResponse?.museums && aiResponse.museums.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        {aiResponse.museums.slice(0, 4).map((m, i) => (
                            <motion.div key={m.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}>
                                <MuseumCard museum={m} showDistance />
                            </motion.div>
                        ))}
                    </div>
                )}

                {/* Suggested Action Chips */}
                {!isUser && aiResponse?.suggestedActions && aiResponse.suggestedActions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                        {aiResponse.suggestedActions.map((action, i) => (
                            <button key={i} type="button" onClick={() => onActionClick(action.label)} className="tag hover:bg-charcoal hover:text-ivory hover:border-charcoal transition-colors cursor-pointer text-xs px-3 py-1 rounded-full border border-museum-border bg-white">
                                {action.label}
                            </button>
                        ))}
                    </div>
                )}
            </div>
        </motion.div>
    )
}

// ─── History Sidebar ─────────────────────────────────────

function ChatHistorySidebar({
    sessions,
    activeSessionId,
    isLoading,
    onSelectSession,
    onNewChat,
}: {
    sessions: ChatSession[]
    activeSessionId?: string
    isLoading: boolean
    onSelectSession: (session: ChatSession) => void
    onNewChat: () => void
}) {
    return (
        <div className="flex flex-col h-full">
            <div className="px-4 pt-4 pb-3 border-b border-museum-border flex-shrink-0">
                <p className="text-[10px] font-semibold text-stone uppercase tracking-widest mb-2">MUSE Chat</p>
                <button
                    type="button"
                    onClick={onNewChat}
                    className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl border border-museum-border bg-museum-bg hover:bg-ivory hover:border-charcoal/30 transition-all text-xs font-medium text-charcoal"
                >
                    <Plus size={13} />
                    New Chat
                </button>
            </div>

            <div className="flex-1 overflow-y-auto py-2">
                {isLoading && (
                    <div className="px-4 py-3 flex items-center gap-2 text-xs text-stone">
                        <Loader2 size={12} className="animate-spin" />
                        Loading...
                    </div>
                )}

                {!isLoading && sessions.length === 0 && (
                    <div className="px-4 py-6 text-center text-xs text-stone">
                        <MessageSquare size={20} className="mx-auto mb-2 opacity-40" />
                        <p>No conversations yet</p>
                        <p className="mt-1 opacity-70">Start chatting to save history</p>
                    </div>
                )}

                {!isLoading && sessions.length > 0 && (
                    <>
                        <p className="px-4 py-1.5 text-[10px] font-semibold text-stone uppercase tracking-wider">Recent</p>
                        {sessions.map(session => (
                            <button
                                key={session.id}
                                type="button"
                                onClick={() => onSelectSession(session)}
                                className={`w-full text-left px-4 py-2.5 hover:bg-museum-bg transition-colors group ${activeSessionId === session.id ? 'bg-ivory border-r-2 border-gold' : ''}`}
                            >
                                <p className={`text-xs font-medium truncate ${activeSessionId === session.id ? 'text-charcoal' : 'text-charcoal-700 group-hover:text-charcoal'}`}>
                                    {session.title || 'New conversation'}
                                </p>
                                <p className="text-[10px] text-stone mt-0.5">
                                    {formatRelativeTime(session.updatedAt || session.createdAt)}
                                </p>
                            </button>
                        ))}
                    </>
                )}
            </div>
        </div>
    )
}

// ─── Main ChatPage ────────────────────────────────────────

export default function ChatPage() {
    const { t, i18n } = useTranslation()
    const navigate = useNavigate()
    const [searchParams, setSearchParams] = useSearchParams()
    const { currentLocation } = useLocationCtx()
    const { user, openAuthModal, isLoading: authLoading } = useAuth()
    const queryClient = useQueryClient()

    const urlMuseumId = searchParams.get('museumId') || undefined
    const urlSessionId = searchParams.get('session') || undefined
    const urlQuery = searchParams.get('q') || undefined

    const [activeMuseum, setActiveMuseum] = useState<Museum | null>(null)
    const [messages, setMessages] = useState<ChatMessage[]>([])
    const [input, setInput] = useState('')
    const [sessionId, setSessionId] = useState<string | undefined>(urlSessionId)
    const [isThinking, setIsThinking] = useState(false)
    const [thinkingStatus, setThinkingStatus] = useState<ThinkingStatus>('thinking')
    const [error, setError] = useState<string | null>(null)
    const [isAtBottom, setIsAtBottom] = useState(true)
    const [sidebarOpen, setSidebarOpen] = useState(true)
    const [sessionLoading, setSessionLoading] = useState(false)

    const messagesEndRef = useRef<HTMLDivElement>(null)
    const scrollContainerRef = useRef<HTMLDivElement>(null)
    const textareaRef = useRef<HTMLTextAreaElement>(null)
    // Prevents session from being loaded multiple times on re-render
    const sessionInitialized = useRef(false)
    // Prevents q from being sent multiple times
    const queryProcessed = useRef(false)

    // ── Fetch history sessions (TanStack Query) ──────────
    const { data: sessions = [], isLoading: sessionsLoading } = useQuery<ChatSession[]>({
        queryKey: ['chat-sessions'],
        queryFn: () => chatService.getSessions(),
        enabled: !authLoading && !!user, // Don't fetch during auth loading or when logged out
        staleTime: 30_000,
        retry: 1, // At most 1 retry to avoid request storms on backend failures
    })

    // ── Load active museum from URL ──────────────────────
    useEffect(() => {
        if (!urlMuseumId) return
        let isMounted = true
        museumService.getById(urlMuseumId)
            .then(data => { if (isMounted && data) setActiveMuseum(data) })
            .catch(err => console.warn('[ChatPage] Failed to fetch active museum:', urlMuseumId, err))
        return () => { isMounted = false }
    }, [urlMuseumId])

    // ── Load existing session from URL on mount ──────────
    const loadSession = useCallback(async (sid: string) => {
        setSessionLoading(true)
        try {
            const session = await chatService.getSession(sid)
            setSessionId(session.id)

            // Restore messages from history
            const restored: ChatMessage[] = session.messages.map(m => ({
                id: m.id,
                sessionId: m.sessionId,
                role: m.role,
                content: m.content,
                language: m.language,
                aiResponse: m.aiResponse,
                createdAt: m.createdAt,
            }))
            setMessages(restored)

            // Restore museum context if session had one
            if (session.activeMuseumId && !urlMuseumId) {
                try {
                    const museum = await museumService.getById(session.activeMuseumId)
                    if (museum) setActiveMuseum(museum)
                } catch (err) {
                    console.warn('[ChatPage] Could not restore museum:', session.activeMuseumId, err)
                }
            }
        } catch (err) {
            console.warn('[ChatPage] Could not load session:', sid, err)
            setError('Unable to load conversation. Starting a new chat.')
            setSessionId(undefined)
        } finally {
            setSessionLoading(false)
        }
    }, [urlMuseumId])

    useEffect(() => {
        if (sessionInitialized.current) return
        sessionInitialized.current = true
        if (urlSessionId) {
            loadSession(urlSessionId)
        }
    }, [urlSessionId, loadSession])

    // ── Process ?q=... from URL (auto-send) ──────────────
    useEffect(() => {
        if (queryProcessed.current || !urlQuery || sessionLoading || sessionsLoading) return
        queryProcessed.current = true
        
        // Remove 'q' from the URL to prevent re-sending on refresh
        setSearchParams(params => {
            params.delete('q')
            return params
        }, { replace: true })
        
        // Slightly delay sending to let React state settle if it's a new chat
        setTimeout(() => {
            sendMessage(urlQuery)
        }, 100)
    }, [urlQuery, sessionLoading, sessionsLoading])

    // ── Auto scroll ─────────────────────────────────────
    const handleScroll = () => {
        if (!scrollContainerRef.current) return
        const { scrollTop, scrollHeight, clientHeight } = scrollContainerRef.current
        setIsAtBottom(scrollHeight - scrollTop - clientHeight < 80)
    }

    const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
        messagesEndRef.current?.scrollIntoView({ behavior })
    }

    useEffect(() => {
        if (isAtBottom) scrollToBottom('smooth')
    }, [messages, isThinking])

    // ── Select a session from history ────────────────────
    const handleSelectSession = useCallback((session: ChatSession) => {
        sessionInitialized.current = false
        setMessages([])
        setActiveMuseum(null)
        setError(null)
        setSearchParams(params => {
            params.set('session', session.id)
            params.delete('museumId')
            return params
        })
        loadSession(session.id)
        sessionInitialized.current = true
    }, [loadSession, setSearchParams])

    // ── New Chat ─────────────────────────────────────────
    const handleNewChat = () => {
        sessionInitialized.current = true
        setMessages([])
        setSessionId(undefined)
        setActiveMuseum(null)
        setError(null)
        setInput('')
        setSearchParams({}) // clear ?session and ?museumId
    }

    // ── Send Message ─────────────────────────────────────
    const sendMessage = async (text: string) => {
        const trimmed = text.trim()
        if (!trimmed || isThinking) return

        const userMsg: ChatMessage = {
            id: `user-${Date.now()}`,
            sessionId: sessionId || 'temp',
            role: 'user',
            content: trimmed,
            language: i18n.language,
            createdAt: new Date().toISOString(),
        }

        setMessages(prev => [...prev, userMsg])
        setInput('')
        if (textareaRef.current) textareaRef.current.style.height = '48px'
        setIsThinking(true)
        setThinkingStatus('thinking')
        setError(null)

        try {
            const statusSequence: ThinkingStatus[] = ['thinking', 'searching_museums', 'checking_details']
            let idx = 0
            const interval = setInterval(() => {
                idx++
                if (idx < statusSequence.length) setThinkingStatus(statusSequence[idx])
                else clearInterval(interval)
            }, 1100)

            const result = await chatService.sendMessage({
                message: trimmed,
                language: i18n.language,
                sessionId,
                activeMuseumId: activeMuseum?.id || urlMuseumId,
                location: currentLocation ?? undefined,
            })

            clearInterval(interval)
            const newSessionId = result.session.id
            setSessionId(newSessionId)

            // Update URL to include session ID so refresh restores the session
            setSearchParams(params => {
                params.set('session', newSessionId)
                return params
            })

            if (result.aiResponse.activeMuseum && !activeMuseum) {
                setActiveMuseum(result.aiResponse.activeMuseum)
            }

            const aiMsg: ChatMessage = {
                id: `ai-${Date.now()}`,
                sessionId: newSessionId,
                role: 'assistant',
                content: result.aiResponse.message,
                language: result.aiResponse.language || i18n.language,
                aiResponse: result.aiResponse,
                createdAt: new Date().toISOString(),
            }

            setMessages(prev => [...prev, aiMsg])

            // Refresh history sidebar and any booking queries with updated session
            queryClient.invalidateQueries({ queryKey: ['chat-sessions'] })
            queryClient.invalidateQueries({ queryKey: ['booking'] })
        } catch (err) {
            const e = err as { message?: string }
            setError(e.message || 'Failed to send message. Please ensure the backend is active.')
        } finally {
            setIsThinking(false)
        }
    }

    const handleConfirmBooking = (pendingId?: string) => {
        if (pendingId) {
            sendMessage(`Please confirm my booking with confirmation ID ${pendingId}`)
        } else {
            sendMessage('Confirm booking')
        }
    }

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            sendMessage(input)
        }
    }

    const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        setInput(e.target.value)
        if (textareaRef.current) {
            textareaRef.current.style.height = '48px'
            textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 140)}px`
        }
    }

    // ── Render ───────────────────────────────────────────

    return (
        <motion.div {...pageTransition} className="min-h-screen bg-museum-bg flex flex-col pt-16">
            <div className="flex flex-1 overflow-hidden" style={{ height: 'calc(100vh - 4rem)' }}>

                {/* ── History Sidebar (desktop) ── */}
                <AnimatePresence>
                    {sidebarOpen && (
                        <motion.div
                            key="sidebar"
                            initial={{ width: 0, opacity: 0 }}
                            animate={{ width: 240, opacity: 1 }}
                            exit={{ width: 0, opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            className="hidden lg:flex flex-col border-r border-museum-border bg-white overflow-hidden flex-shrink-0"
                            style={{ width: 240 }}
                        >
                            {user ? (
                                <ChatHistorySidebar
                                    sessions={sessions}
                                    activeSessionId={sessionId}
                                    isLoading={sessionsLoading}
                                    onSelectSession={handleSelectSession}
                                    onNewChat={handleNewChat}
                                />
                            ) : (
                                <div className="flex flex-col h-full p-4">
                                    <p className="text-[10px] font-semibold text-stone uppercase tracking-widest mb-3">MUSE Chat</p>
                                    <button
                                        type="button"
                                        onClick={handleNewChat}
                                        className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl border border-museum-border bg-museum-bg hover:bg-ivory transition-all text-xs font-medium text-charcoal mb-4"
                                    >
                                        <Plus size={13} /> New Chat
                                    </button>
                                    <div className="flex-1 flex flex-col items-center justify-center text-center px-2">
                                        <MessageSquare size={20} className="text-stone mb-2 opacity-50" />
                                        <p className="text-xs text-stone mb-3">Sign in to save your conversations.</p>
                                        <button
                                            type="button"
                                            onClick={() => openAuthModal()}
                                            className="px-3 py-2 rounded-lg bg-charcoal text-ivory text-xs font-medium hover:bg-charcoal-800 transition-colors"
                                        >
                                            Sign In
                                        </button>
                                    </div>
                                </div>
                            )}
                        </motion.div>
                    )}
                </AnimatePresence>

                {/* ── Main Chat Area ── */}
                <div className="flex-1 flex flex-col min-w-0">
                    {/* Header */}
                    <div className="bg-white border-b border-museum-border z-20 shadow-2xs">
                        <div className="section-container py-3 flex items-center justify-between max-w-full">
                            <div className="flex items-center gap-3">
                                {/* Sidebar toggle */}
                                <button
                                    type="button"
                                    onClick={() => setSidebarOpen(v => !v)}
                                    className="hidden lg:flex p-1.5 rounded-lg text-stone hover:text-charcoal hover:bg-museum-bg transition-colors"
                                    aria-label={sidebarOpen ? 'Close history' : 'Open history'}
                                >
                                    {sidebarOpen ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
                                </button>

                                <div className="w-8 h-8 rounded-full bg-charcoal flex items-center justify-center">
                                    <span className="text-white text-xs font-serif font-light">M</span>
                                </div>
                                <div>
                                    <h1 className="font-medium text-charcoal text-sm">MUSE AI Assistant</h1>
                                    <p className="text-[11px] text-stone">
                                        {i18n.language.toUpperCase()} · {activeMuseum ? activeMuseum.name : (currentLocation?.city || 'India')}
                                    </p>
                                </div>
                            </div>

                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={handleNewChat}
                                    className="btn-ghost text-xs gap-1 py-1.5 px-3 rounded-lg flex items-center"
                                >
                                    <Plus size={13} />
                                    {t('chat.newChat', 'New Chat')}
                                </button>
                            </div>
                        </div>

                        {/* Active Museum Context */}
                        {activeMuseum && (
                            <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="bg-ivory border-t border-museum-border/60 py-2 px-4 sm:px-8 flex items-center justify-between text-xs">
                                <div className="flex items-center gap-2 truncate">
                                    <span className="text-sm">🏛️</span>
                                    <div className="truncate">
                                        <span className="font-semibold text-charcoal truncate">{activeMuseum.name}</span>
                                        <span className="text-stone ml-2">{[activeMuseum.location.city, 'Exploring with MUSE'].filter(Boolean).join(' · ')}</span>
                                    </div>
                                </div>
                                <Link to={`/museums/${activeMuseum.id}`} className="text-gold font-medium hover:underline flex-shrink-0 ml-3 flex items-center gap-1">
                                    <span>View Museum</span>
                                    <ExternalLink size={11} />
                                </Link>
                            </motion.div>
                        )}
                    </div>

                    {/* Loading session indicator */}
                    {sessionLoading && (
                        <div className="flex items-center justify-center py-8 text-xs text-stone gap-2">
                            <Loader2 size={14} className="animate-spin text-gold" />
                            Restoring conversation...
                        </div>
                    )}

                    {/* Scrollable Messages */}
                    {!sessionLoading && (
                        <div ref={scrollContainerRef} onScroll={handleScroll} className="flex-1 overflow-y-auto">
                            <div className="section-container py-6 max-w-3xl mx-auto">
                                {/* Empty State */}
                                {messages.length === 0 && (
                                    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="text-center py-10 sm:py-14">
                                        <div className="w-14 h-14 rounded-2xl bg-charcoal flex items-center justify-center mx-auto mb-4 shadow-sm">
                                            <span className="text-white text-xl font-serif font-light">M</span>
                                        </div>
                                        {activeMuseum ? (
                                            <>
                                                <h2 className="font-serif text-2xl text-charcoal mb-2">Exploring {activeMuseum.name}</h2>
                                                <p className="text-museum-muted text-sm max-w-md mx-auto mb-6">
                                                    Hi! I'm MUSE 👋 I can help you discover exhibits, check timings, ticket prices, and book tickets for {activeMuseum.name}.
                                                </p>
                                                <div className="flex flex-wrap gap-2 justify-center max-w-lg mx-auto">
                                                    <button type="button" onClick={() => sendMessage(`What are the key highlights and special exhibits at ${activeMuseum.name}?`)} className="px-4 py-2 rounded-full border border-museum-border bg-white text-xs font-medium text-charcoal hover:border-charcoal hover:bg-ivory transition-all shadow-2xs">✨ What's special here?</button>
                                                    <button type="button" onClick={() => sendMessage(`Is ${activeMuseum.name} family-friendly and good for children?`)} className="px-4 py-2 rounded-full border border-museum-border bg-white text-xs font-medium text-charcoal hover:border-charcoal hover:bg-ivory transition-all shadow-2xs">👨‍👩‍👧 Family friendly?</button>
                                                    <button type="button" onClick={() => sendMessage(`What are the opening hours, rules, and best time to visit ${activeMuseum.name}?`)} className="px-4 py-2 rounded-full border border-museum-border bg-white text-xs font-medium text-charcoal hover:border-charcoal hover:bg-ivory transition-all shadow-2xs">🗺 Plan my visit</button>
                                                    <button type="button" onClick={() => sendMessage(`Book 2 tickets for tomorrow for ${activeMuseum.name}`)} className="px-4 py-2 rounded-full border border-gold/50 bg-gold/5 text-xs font-medium text-gold-800 hover:bg-gold/15 transition-all shadow-2xs">🎟 Book tickets</button>
                                                </div>
                                            </>
                                        ) : (
                                            <>
                                                <h2 className="font-serif text-2xl text-charcoal mb-2">{t('chat.title', 'Explore with MUSE')}</h2>
                                                <p className="text-museum-muted text-sm max-w-md mx-auto mb-8">{t('chat.subtitle', 'Ask about any museum, get personalized recommendations, plan itineraries, and book tickets.')}</p>
                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-xl mx-auto text-left">
                                                    {GENERAL_SUGGESTIONS.map(s => (
                                                        <button key={s.key} type="button" onClick={() => sendMessage(s.prompt)} className="flex items-center gap-3 p-3 rounded-xl border border-museum-border bg-white text-xs text-charcoal hover:border-charcoal hover:bg-ivory transition-all shadow-2xs group">
                                                            <span className="text-lg">{s.emoji}</span>
                                                            <div className="flex-1 min-w-0">
                                                                <span className="font-medium block text-charcoal group-hover:text-charcoal-950">{s.label}</span>
                                                                <span className="text-stone text-[11px] truncate block">{s.prompt}</span>
                                                            </div>
                                                        </button>
                                                    ))}
                                                </div>
                                            </>
                                        )}
                                    </motion.div>
                                )}

                                {/* Messages List */}
                                <div className="space-y-5">
                                    <AnimatePresence>
                                        {messages.map(msg => (
                                            <MessageBubble
                                                key={msg.id}
                                                msg={msg}
                                                onActionClick={prompt => sendMessage(prompt)}
                                                onConfirmBooking={handleConfirmBooking}
                                            />
                                        ))}
                                    </AnimatePresence>

                                    <AnimatePresence>
                                        {isThinking && <ThinkingIndicator status={thinkingStatus} />}
                                    </AnimatePresence>

                                    <AnimatePresence>
                                        {error && (
                                            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="p-4 rounded-xl bg-red-50 border border-red-200 text-center">
                                                <p className="text-xs text-red-600 font-medium">{error}</p>
                                                <button type="button" onClick={() => setError(null)} className="text-[11px] text-stone underline mt-1">Dismiss</button>
                                            </motion.div>
                                        )}
                                    </AnimatePresence>

                                    <div ref={messagesEndRef} />
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Scroll to bottom indicator */}
                    {!isAtBottom && messages.length > 2 && (
                        <div className="sticky bottom-20 flex justify-center z-10 pointer-events-none">
                            <button type="button" onClick={() => scrollToBottom('smooth')} className="pointer-events-auto bg-charcoal text-white text-xs py-1.5 px-3.5 rounded-full shadow-md flex items-center gap-1.5 hover:bg-charcoal-800 transition-all">
                                <span>New response</span>
                                <ChevronDown size={14} />
                            </button>
                        </div>
                    )}

                    {/* Composer Footer */}
                    <div className="bg-white border-t border-museum-border sticky bottom-0 z-20">
                        <div className="section-container py-3 max-w-3xl mx-auto">
                            <div className="flex items-end gap-2.5">
                                <div className="flex-1 relative">
                                    <textarea
                                        ref={textareaRef}
                                        value={input}
                                        onChange={handleInputChange}
                                        onKeyDown={handleKeyDown}
                                        placeholder={activeMuseum ? `Ask MUSE about ${activeMuseum.name}...` : t('chat.placeholder', 'Tell MUSE what you are looking for...')}
                                        rows={1}
                                        className="w-full resize-none rounded-2xl border border-museum-border bg-museum-bg px-4 py-3 text-sm text-charcoal placeholder:text-stone outline-none focus:border-gold/60 focus:bg-white transition-all max-h-36 leading-normal"
                                        disabled={isThinking || sessionLoading}
                                        style={{ minHeight: '48px' }}
                                    />
                                </div>
                                <button
                                    type="button"
                                    onClick={() => sendMessage(input)}
                                    disabled={!input.trim() || isThinking || sessionLoading}
                                    className="flex-shrink-0 w-11 h-11 rounded-xl bg-charcoal text-white flex items-center justify-center transition-all hover:bg-charcoal-800 disabled:opacity-35 disabled:cursor-not-allowed shadow-xs"
                                    aria-label={t('chat.send', 'Send message')}
                                >
                                    {isThinking ? <Loader2 size={17} className="animate-spin" /> : <Send size={16} />}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </motion.div>
    )
}
