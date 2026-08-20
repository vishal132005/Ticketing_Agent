import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useQuery } from '@tanstack/react-query'
import {
    Calendar,
    Clock,
    Users,
    QrCode,
    Receipt as ReceiptIcon,
    ArrowLeft,
    Loader2,
    Ticket as TicketIcon,
    AlertCircle,
    CheckCircle2,
    CreditCard,
} from 'lucide-react'
import { bookingService } from '@/services/bookingService'
import { paymentService } from '@/services/paymentService'
import { useAuth } from '@/contexts/AuthContext'
import { TicketReceiptModal } from '@/components/booking/TicketReceiptModal'
import { pageTransition } from '@/animations/variants'
import type { Booking } from '@/types'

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

export default function BookingsPage() {
    const { user, openAuthModal } = useAuth()
    const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null)
    const [modalTab, setModalTab] = useState<'ticket' | 'receipt'>('ticket')
    const [isModalOpen, setIsModalOpen] = useState(false)
    const [payingBookingId, setPayingBookingId] = useState<string | null>(null)
    const [payError, setPayError] = useState<string | null>(null)

    const { data: bookings = [], isLoading, refetch } = useQuery<Booking[]>({
        queryKey: ['bookings'],
        queryFn: () => bookingService.getBookings(),
        enabled: !!user,
        staleTime: 10_000,
    })

    const handleOpenModal = (booking: Booking, tab: 'ticket' | 'receipt') => {
        setSelectedBooking(booking)
        setModalTab(tab)
        setIsModalOpen(true)
    }

    const handlePay = async (booking: Booking) => {
        setPayingBookingId(booking.id)
        setPayError(null)

        await paymentService.openCheckout({
            bookingId: booking.id,
            museumName: booking.museumName,
            onSuccess: () => {
                setPayingBookingId(null)
                refetch()
            },
            onFailure: (err) => {
                setPayingBookingId(null)
                setPayError(err.message || 'Payment was not completed')
            },
            onDismiss: () => {
                setPayingBookingId(null)
            },
        })
    }

    if (!user) {
        return (
            <motion.div {...pageTransition} className="min-h-screen bg-museum-bg pt-28 pb-16">
                <div className="section-container max-w-xl mx-auto text-center px-4">
                    <div className="w-16 h-16 rounded-2xl bg-charcoal text-white flex items-center justify-center mx-auto mb-4 shadow-sm">
                        <TicketIcon size={28} />
                    </div>
                    <h1 className="font-serif text-2xl text-charcoal font-bold mb-2">My Bookings</h1>
                    <p className="text-museum-muted text-sm mb-6">
                        Please sign in to view your museum tickets, QR tokens, and payment receipts.
                    </p>
                    <button
                        type="button"
                        onClick={() => openAuthModal()}
                        className="btn-primary py-2.5 px-6 rounded-xl text-xs font-medium"
                    >
                        Sign In to View Bookings
                    </button>
                </div>
            </motion.div>
        )
    }

    return (
        <motion.div {...pageTransition} className="min-h-screen bg-museum-bg pt-24 pb-16">
            <div className="section-container max-w-4xl mx-auto px-4">
                {/* Header */}
                <div className="flex items-center justify-between mb-8 pb-4 border-b border-museum-border">
                    <div>
                        <Link to="/chat" className="inline-flex items-center gap-1.5 text-xs text-stone hover:text-charcoal mb-2 transition-colors">
                            <ArrowLeft size={13} />
                            Back to AI Chat
                        </Link>
                        <h1 className="font-serif text-2xl text-charcoal font-bold">My Bookings & Tickets</h1>
                        <p className="text-museum-muted text-xs mt-0.5">
                            Manage your reserved visits, download verified QR tickets, and view tax receipts.
                        </p>
                    </div>
                </div>

                {/* Error Banner */}
                {payError && (
                    <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <AlertCircle size={15} />
                            <span>{payError}</span>
                        </div>
                        <button type="button" onClick={() => setPayError(null)} className="underline text-[11px]">
                            Dismiss
                        </button>
                    </div>
                )}

                {/* Loading State */}
                {isLoading && (
                    <div className="flex flex-col items-center justify-center py-20 text-stone text-xs gap-3">
                        <Loader2 size={20} className="animate-spin text-gold" />
                        <span>Loading your tickets...</span>
                    </div>
                )}

                {/* Empty State */}
                {!isLoading && bookings.length === 0 && (
                    <div className="text-center py-16 bg-white rounded-3xl border border-museum-border p-8 max-w-lg mx-auto shadow-xs">
                        <div className="w-14 h-14 rounded-2xl bg-museum-bg flex items-center justify-center mx-auto mb-4 text-stone">
                            <TicketIcon size={24} />
                        </div>
                        <h3 className="font-serif text-lg font-bold text-charcoal mb-1">No bookings yet</h3>
                        <p className="text-museum-muted text-xs mb-6 max-w-xs mx-auto">
                            You have not booked any museum tickets yet. Ask MUSE to discover museums and reserve your pass!
                        </p>
                        <Link to="/chat" className="btn-primary py-2.5 px-6 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 shadow-xs">
                            Start Exploring in Chat
                        </Link>
                    </div>
                )}

                {/* Bookings List */}
                {!isLoading && bookings.length > 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {bookings.map((booking) => {
                            const isConfirmed = booking.status === 'confirmed' || booking.status === 'used'
                            const isPending = booking.status === 'pending_payment'
                            const formattedDate = formatDisplayDate(booking.visitDate)
                            const ticket = booking.tickets && booking.tickets[0]

                            return (
                                <motion.div
                                    key={booking.id}
                                    initial={{ opacity: 0, y: 12 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    className="bg-white rounded-3xl border border-museum-border p-5 shadow-xs flex flex-col justify-between space-y-4 hover:shadow-sm transition-all"
                                >
                                    <div>
                                        <div className="flex items-start justify-between border-b border-museum-border pb-3 mb-3">
                                            <div>
                                                <span className="text-[10px] font-mono text-stone font-semibold block">
                                                    {booking.bookingReference}
                                                </span>
                                                <h3 className="font-serif text-base font-bold text-charcoal">
                                                    {booking.museumName || 'Museum Ticket'}
                                                </h3>
                                            </div>

                                            {isConfirmed && (
                                                <span className="text-[10px] font-semibold px-2.5 py-1 rounded-full bg-green-50 text-green-700 border border-green-200 flex items-center gap-1">
                                                    <CheckCircle2 size={11} />
                                                    {booking.status === 'used' ? 'Used' : 'Confirmed'}
                                                </span>
                                            )}
                                            {isPending && (
                                                <span className="text-[10px] font-semibold px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 flex items-center gap-1">
                                                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                                                    Payment Pending
                                                </span>
                                            )}
                                            {booking.status === 'cancelled' && (
                                                <span className="text-[10px] font-semibold px-2.5 py-1 rounded-full bg-red-50 text-red-700 border border-red-200">
                                                    Cancelled
                                                </span>
                                            )}
                                        </div>

                                        <div className="grid grid-cols-2 gap-2 text-xs">
                                            <div className="bg-museum-bg p-2.5 rounded-xl flex items-center gap-2">
                                                <Calendar size={13} className="text-gold flex-shrink-0" />
                                                <span className="font-medium text-charcoal truncate">{formattedDate}</span>
                                            </div>
                                            <div className="bg-museum-bg p-2.5 rounded-xl flex items-center gap-2">
                                                <Clock size={13} className="text-gold flex-shrink-0" />
                                                <span className="font-medium text-charcoal truncate">{booking.visitTime || '10:00 AM'}</span>
                                            </div>
                                            <div className="bg-museum-bg p-2.5 rounded-xl flex items-center gap-2">
                                                <Users size={13} className="text-gold flex-shrink-0" />
                                                <span className="font-medium text-charcoal truncate">
                                                    {booking.visitorCount} × {booking.ticketType || 'Adult'}
                                                </span>
                                            </div>
                                            <div className="bg-museum-bg p-2.5 rounded-xl flex items-center gap-2">
                                                <CreditCard size={13} className="text-gold flex-shrink-0" />
                                                <span className="font-medium text-charcoal truncate">
                                                    {booking.amount === 0 ? 'Free Entry' : `₹${booking.amount}`}
                                                </span>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Action Buttons */}
                                    <div className="pt-2 border-t border-museum-border/60 flex items-center gap-2">
                                        {isConfirmed ? (
                                            <>
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenModal(booking, 'ticket')}
                                                    className="flex-1 btn-primary py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 shadow-xs"
                                                >
                                                    <QrCode size={13} />
                                                    View Ticket
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenModal(booking, 'receipt')}
                                                    className="px-3.5 py-2 rounded-xl border border-museum-border text-charcoal text-xs font-medium hover:bg-museum-bg transition-colors flex items-center gap-1"
                                                >
                                                    <ReceiptIcon size={13} />
                                                    Receipt
                                                </button>
                                            </>
                                        ) : isPending ? (
                                            <button
                                                type="button"
                                                onClick={() => handlePay(booking)}
                                                disabled={payingBookingId === booking.id}
                                                className="w-full bg-amber-500 hover:bg-amber-600 text-white py-2.5 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-colors shadow-xs disabled:opacity-50"
                                            >
                                                {payingBookingId === booking.id ? (
                                                    <>
                                                        <Loader2 size={13} className="animate-spin" />
                                                        Connecting Razorpay...
                                                    </>
                                                ) : (
                                                    <>
                                                        <CreditCard size={13} />
                                                        Pay ₹{booking.amount} Now
                                                    </>
                                                )}
                                            </button>
                                        ) : (
                                            <span className="text-xs text-stone italic">No active actions</span>
                                        )}
                                    </div>
                                </motion.div>
                            )
                        })}
                    </div>
                )}
            </div>

            {/* Ticket & Receipt Modal */}
            {selectedBooking && (
                <TicketReceiptModal
                    isOpen={isModalOpen}
                    onClose={() => setIsModalOpen(false)}
                    booking={selectedBooking}
                    ticket={selectedBooking.tickets && selectedBooking.tickets[0]}
                    initialTab={modalTab}
                />
            )}
        </motion.div>
    )
}
