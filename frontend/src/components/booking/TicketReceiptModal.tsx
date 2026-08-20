import React, { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
    X,
    QrCode,
    Receipt as ReceiptIcon,
    Printer,
    Calendar,
    Clock,
    Users,
    CheckCircle2,
    Building2,
    CreditCard,
    ShieldCheck,
} from 'lucide-react'
import type { BookingSummary, Booking, Ticket, Receipt } from '@/types'

interface TicketReceiptModalProps {
    isOpen: boolean
    onClose: () => void
    booking: BookingSummary | Booking
    ticket?: Ticket | null
    receipt?: Receipt | null
    initialTab?: 'ticket' | 'receipt'
}

export const TicketReceiptModal: React.FC<TicketReceiptModalProps> = ({
    isOpen,
    onClose,
    booking,
    ticket,
    receipt,
    initialTab = 'ticket',
}) => {
    const [activeTab, setActiveTab] = useState<'ticket' | 'receipt'>(initialTab)

    if (!isOpen) return null

    const b = booking as any
    const museumName = b.museumName || 'Museum Ticket'
    const bookingRef = b.bookingReference || 'MUSE-BOOKING'
    const visitDate = b.displayDate || b.date || b.visitDate || 'Selected Date'
    const visitTime = b.time || b.visitTime || '10:00 AM'
    const visitorCount = b.ticketCount || b.visitorCount || 1
    const ticketType = b.ticketType || 'Adult (General Entry)'
    const totalAmount = b.totalAmount !== undefined ? b.totalAmount : (b.amount !== undefined ? b.amount : 0)
    const paymentId = b.paymentId || (receipt?.paymentId) || 'Verified'
    const qrDataUrl = ticket?.qrDataUrl || b.qrDataUrl

    const handlePrint = () => {
        window.print()
    }

    return (
        <AnimatePresence>
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-charcoal/60 backdrop-blur-xs overflow-y-auto">
                <motion.div
                    initial={{ opacity: 0, scale: 0.95, y: 16 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95, y: 16 }}
                    transition={{ duration: 0.2 }}
                    className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border border-museum-border overflow-hidden my-8"
                >
                    {/* Header */}
                    <div className="flex items-center justify-between px-6 pt-6 pb-4 border-b border-museum-border">
                        <div className="flex items-center gap-2">
                            <span className="w-8 h-8 rounded-full bg-charcoal text-white text-xs font-serif font-light flex items-center justify-center">
                                M
                            </span>
                            <div>
                                <h3 className="font-serif text-base font-semibold text-charcoal">
                                    {activeTab === 'ticket' ? 'Verified Digital Ticket' : 'Payment Receipt'}
                                </h3>
                                <p className="text-[11px] text-stone font-mono">{bookingRef}</p>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={onClose}
                            className="p-2 text-stone hover:text-charcoal hover:bg-museum-bg rounded-full transition-colors"
                            aria-label="Close"
                        >
                            <X size={18} />
                        </button>
                    </div>

                    {/* Tab Navigation */}
                    <div className="flex border-b border-museum-border bg-museum-bg/40 px-6 pt-2">
                        <button
                            type="button"
                            onClick={() => setActiveTab('ticket')}
                            className={`flex items-center gap-2 py-2.5 px-4 text-xs font-medium border-b-2 transition-all cursor-pointer ${
                                activeTab === 'ticket'
                                    ? 'border-charcoal text-charcoal font-semibold'
                                    : 'border-transparent text-stone hover:text-charcoal'
                            }`}
                        >
                            <QrCode size={14} />
                            Digital Ticket
                        </button>
                        <button
                            type="button"
                            onClick={() => setActiveTab('receipt')}
                            className={`flex items-center gap-2 py-2.5 px-4 text-xs font-medium border-b-2 transition-all cursor-pointer ${
                                activeTab === 'receipt'
                                    ? 'border-charcoal text-charcoal font-semibold'
                                    : 'border-transparent text-stone hover:text-charcoal'
                            }`}
                        >
                            <ReceiptIcon size={14} />
                            Payment Receipt
                        </button>
                    </div>

                    {/* Modal Content */}
                    <div className="p-6 space-y-5 max-h-[70vh] overflow-y-auto">
                        {activeTab === 'ticket' ? (
                            /* ─── DIGITAL TICKET VIEW ─── */
                            <div className="space-y-4">
                                {/* Museum Banner */}
                                <div className="bg-museum-bg p-4 rounded-2xl border border-museum-border space-y-1">
                                    <div className="flex items-center justify-between">
                                        <span className="text-[10px] font-semibold uppercase tracking-wider text-gold-700 bg-gold/10 px-2 py-0.5 rounded-full flex items-center gap-1">
                                            <ShieldCheck size={11} />
                                            Confirmed & Valid
                                        </span>
                                        <span className="font-mono text-xs font-semibold text-charcoal">{bookingRef}</span>
                                    </div>
                                    <h4 className="font-serif text-base font-bold text-charcoal pt-1">{museumName}</h4>
                                </div>

                                {/* QR Code Display */}
                                <div className="flex flex-col items-center justify-center p-5 bg-white border border-museum-border/80 rounded-2xl shadow-2xs space-y-2.5 text-center">
                                    {qrDataUrl ? (
                                        <img
                                            src={qrDataUrl}
                                            alt="Booking QR Code"
                                            className="w-44 h-44 rounded-xl border border-stone-200 p-2 shadow-xs object-contain"
                                        />
                                    ) : (
                                        <div className="w-44 h-44 rounded-xl border border-dashed border-stone-300 flex flex-col items-center justify-center text-stone bg-museum-bg/50">
                                            <QrCode size={48} className="opacity-40 mb-2" />
                                            <span className="text-[11px]">QR Code Verified</span>
                                        </div>
                                    )}
                                    <p className="text-[11px] font-mono text-stone font-medium">
                                        {ticket?.ticketNumber || `TKT-${bookingRef}`}
                                    </p>
                                    <p className="text-[11px] text-museum-muted max-w-[240px]">
                                        Scan this QR token at the turnstile or museum front desk for priority admission.
                                    </p>
                                </div>

                                {/* Key Visit Details */}
                                <div className="grid grid-cols-2 gap-2.5 text-xs">
                                    <div className="bg-museum-bg p-3 rounded-xl flex items-start gap-2">
                                        <Calendar size={15} className="text-gold mt-0.5 flex-shrink-0" />
                                        <div>
                                            <span className="text-stone block text-[10px]">Visit Date</span>
                                            <span className="font-medium text-charcoal">{visitDate}</span>
                                        </div>
                                    </div>
                                    <div className="bg-museum-bg p-3 rounded-xl flex items-start gap-2">
                                        <Clock size={15} className="text-gold mt-0.5 flex-shrink-0" />
                                        <div>
                                            <span className="text-stone block text-[10px]">Slot Time</span>
                                            <span className="font-medium text-charcoal">{visitTime}</span>
                                        </div>
                                    </div>
                                    <div className="bg-museum-bg p-3 rounded-xl flex items-start gap-2">
                                        <Users size={15} className="text-gold mt-0.5 flex-shrink-0" />
                                        <div>
                                            <span className="text-stone block text-[10px]">Visitors</span>
                                            <span className="font-medium text-charcoal">{visitorCount} × {ticketType}</span>
                                        </div>
                                    </div>
                                    <div className="bg-museum-bg p-3 rounded-xl flex items-start gap-2">
                                        <CreditCard size={15} className="text-gold mt-0.5 flex-shrink-0" />
                                        <div>
                                            <span className="text-stone block text-[10px]">Amount Paid</span>
                                            <span className="font-medium text-charcoal">
                                                {totalAmount === 0 ? 'Free Entry' : `₹${totalAmount}`}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ) : (
                            /* ─── PAYMENT RECEIPT VIEW ─── */
                            <div className="space-y-4">
                                <div className="bg-museum-bg p-4 rounded-2xl border border-museum-border space-y-2">
                                    <div className="flex items-center justify-between border-b border-museum-border/60 pb-2">
                                        <span className="text-xs font-semibold text-charcoal">Tax Invoice & Receipt</span>
                                        <span className="text-[10px] font-mono text-stone">
                                            {receipt?.receiptNumber || `RCP-${bookingRef}`}
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                                        <div>
                                            <span className="text-stone block text-[10px]">Gateway</span>
                                            <span className="font-medium text-charcoal flex items-center gap-1">
                                                <CheckCircle2 size={12} className="text-green-600" />
                                                Razorpay (Test Mode)
                                            </span>
                                        </div>
                                        <div>
                                            <span className="text-stone block text-[10px]">Payment ID</span>
                                            <span className="font-mono text-[11px] text-charcoal truncate block">
                                                {paymentId}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                {/* Line Items */}
                                <div className="border border-museum-border rounded-2xl p-4 space-y-3">
                                    <h5 className="text-xs font-semibold text-charcoal border-b border-museum-border/60 pb-2 flex items-center gap-1.5">
                                        <Building2 size={13} className="text-gold" />
                                        {museumName}
                                    </h5>

                                    <div className="space-y-2 text-xs">
                                        <div className="flex justify-between text-charcoal">
                                            <span>{visitorCount} × {ticketType}</span>
                                            <span className="font-medium">₹{totalAmount}</span>
                                        </div>
                                        <div className="flex justify-between text-stone text-[11px]">
                                            <span>Convenience & Platform Fee</span>
                                            <span>₹0.00</span>
                                        </div>
                                        <div className="flex justify-between text-stone text-[11px]">
                                            <span>Applicable GST (0%)</span>
                                            <span>₹0.00</span>
                                        </div>
                                    </div>

                                    <div className="border-t border-dashed border-museum-border pt-3 flex justify-between items-center text-sm">
                                        <span className="font-semibold text-charcoal">Total Amount Paid</span>
                                        <span className="font-serif font-bold text-base text-charcoal">
                                            {totalAmount === 0 ? 'Free Entry' : `₹${totalAmount} INR`}
                                        </span>
                                    </div>
                                </div>

                                <div className="text-[10px] text-stone text-center bg-museum-bg/40 p-2.5 rounded-xl border border-museum-border/60">
                                    Payment processed securely via Razorpay Test Environment. No real funds were charged.
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Footer Actions */}
                    <div className="px-6 py-4 border-t border-museum-border bg-museum-bg flex items-center justify-between gap-3">
                        <button
                            type="button"
                            onClick={handlePrint}
                            className="flex items-center gap-1.5 px-4 py-2 rounded-xl border border-museum-border bg-white text-xs font-medium text-charcoal hover:bg-ivory transition-colors shadow-2xs"
                        >
                            <Printer size={13} />
                            Print / Save PDF
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            className="btn-primary py-2 px-5 text-xs font-medium rounded-xl shadow-xs"
                        >
                            Done
                        </button>
                    </div>
                </motion.div>
            </div>
        </AnimatePresence>
    )
}

export default TicketReceiptModal
