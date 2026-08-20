import { useState, useRef, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { motion, AnimatePresence } from 'framer-motion'
import { Send, MessageCircle, Plus, Check, Loader2 } from 'lucide-react'
import { chatService } from '@/services/chatService'
import type { ChatMessage, AIResponse, ToolCall } from '@/types'
import { chatMessage, listItem, pageTransition } from '@/animations/variants'
import { useLocation as useLocationCtx } from '@/contexts/LocationContext'
import MuseumCard from '@/components/museum/MuseumCard'

type ThinkingStatus = 'thinking' | 'searching_museums' | 'checking_details' | 'planning_route' | 'creating_itinerary'

const QUICK_SUGGESTIONS = [
    { key: 'chat.suggestions.history', emoji: '🏺' },
    { key: 'chat.suggestions.art', emoji: '🎨' },
    { key: 'chat.suggestions.architecture', emoji: '🏛️' },
    { key: 'chat.suggestions.family', emoji: '👨‍👩‍👧‍👦' },
    { key: 'chat.suggestions.science', emoji: '🔬' },
    { key: 'chat.suggestions.culture', emoji: '🎭' },
]

function ThinkingIndicator({ status }: { status: ThinkingStatus }) {
    const { t } = useTranslation()
    const labels: Record<ThinkingStatus, string> = {
        thinking: t('chat.thinking'),
        searching_museums: t('chat.findingMuseums'),
        checking_details: t('chat.checkingDetails'),
        planning_route: t('chat.planningRoute'),
        creating_itinerary: t('chat.creatingItinerary'),
    }

    return (
        <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex items-start gap-3"
        >
            <MuseAvatar />
            <div className="bg-ivory border border-museum-border rounded-xl rounded-tl-none px-4 py-3">
                <div className="flex items-center gap-2 text-sm text-museum-muted">
                    <Loader2 size={14} className="animate-spin text-gold" />
                    <span>{labels[status]}</span>
                </div>
            </div>
        </motion.div>
    )
}

function ToolCallProgress({ toolCalls }: { toolCalls: ToolCall[] }) {
    if (!toolCalls || toolCalls.length === 0) return null
    return (
        <div className="mt-3 space-y-1.5">
            {toolCalls.map((tc, i) => (
                <motion.div
                    key={tc.id}
                    variants={listItem}
                    initial="hidden"
                    animate="visible"
                    custom={i}
                    className="flex items-center gap-2 text-xs text-museum-muted"
                >
                    {tc.status === 'done' ? (
                        <Check size={12} className="text-green-500 flex-shrink-0" />
                    ) : (
                        <div className="w-3 h-3 border border-gold border-t-transparent rounded-full animate-spin flex-shrink-0" />
                    )}
                    <span className={tc.status === 'done' ? 'text-charcoal-500' : ''}>
                        {tc.name.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())}
                    </span>
                </motion.div>
            ))}
        </div>
    )
}

function MuseAvatar() {
    return (
        <div className="w-8 h-8 rounded-full bg-charcoal flex-shrink-0 flex items-center justify-center mt-1">
            <span className="text-white text-xs font-serif font-light">M</span>
        </div>
    )
}

import { TripExtrasCard } from '@/components/chat/TripExtras'

function MessageBubble({ msg }: { msg: ChatMessage }) {
    const isUser = msg.role === 'user'
    const aiResponse: AIResponse | undefined = msg.aiResponse

    return (
        <motion.div
            variants={chatMessage}
            initial="hidden"
            animate="visible"
            layout
            className={`flex ${isUser ? 'justify-end' : 'items-start gap-3'}`}
        >
            {!isUser && <MuseAvatar />}
            <div className={`max-w-[80%] md:max-w-[70%] space-y-3 ${isUser ? '' : ''}`}>
                {/* Text bubble */}
                <div className={`px-4 py-3 rounded-2xl text-sm leading-relaxed
          ${isUser
                        ? 'bg-charcoal text-ivory rounded-tr-none'
                        : 'bg-white border border-museum-border text-charcoal rounded-tl-none shadow-sm'
                    }`}>
                    {msg.content}
                    {aiResponse?.toolCalls && !isUser && (
                        <ToolCallProgress toolCalls={aiResponse.toolCalls} />
                    )}
                </div>

                {/* Trip Extras (Weather & Nearby Cafes/Restaurants) */}
                {aiResponse?.tripExtras && (
                    <TripExtrasCard extras={aiResponse.tripExtras} />
                )}

                {/* Museum cards */}
                {aiResponse?.museums && aiResponse.museums.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {aiResponse.museums.slice(0, 4).map((museum, i) => (
                            <motion.div
                                key={museum.id}
                                initial={{ opacity: 0, y: 12 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: i * 0.08, duration: 0.35 }}
                            >
                                <MuseumCard museum={museum} />
                            </motion.div>
                        ))}
                    </div>
                )}

                {/* Suggested actions */}
                {aiResponse?.suggestedActions && aiResponse.suggestedActions.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                        {aiResponse.suggestedActions.map((action, i) => (
                            <button key={i} className="tag hover:bg-charcoal hover:text-ivory hover:border-charcoal transition-colors cursor-pointer text-xs">
                                {action.label}
                            </button>
                        ))}
                    </div>
                )}
            </div>
        </motion.div>
    )
}

export default function ChatPage() {
    const { t, i18n } = useTranslation()
    const { currentLocation } = useLocationCtx()

    const [messages, setMessages] = useState<ChatMessage[]>([])
    const [input, setInput] = useState('')
    const [sessionId, setSessionId] = useState<string | undefined>(undefined)
    const [isThinking, setIsThinking] = useState(false)
    const [thinkingStatus, setThinkingStatus] = useState<ThinkingStatus>('thinking')
    const [error, setError] = useState<string | null>(null)

    const messagesEndRef = useRef<HTMLDivElement>(null)

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    }

    useEffect(scrollToBottom, [messages, isThinking])

    const sendMessage = async (text: string) => {
        if (!text.trim() || isThinking) return

        const userMsg: ChatMessage = {
            id: `user-${Date.now()}`,
            sessionId: sessionId || 'temp',
            role: 'user',
            content: text.trim(),
            language: i18n.language,
            createdAt: new Date().toISOString(),
        }
        setMessages(prev => [...prev, userMsg])
        setInput('')
        setIsThinking(true)
        setThinkingStatus('thinking')
        setError(null)

        try {
            // Simulate thinking status progression
            const statusSequence: ThinkingStatus[] = ['thinking', 'searching_museums', 'checking_details']
            let idx = 0
            const interval = setInterval(() => {
                idx++
                if (idx < statusSequence.length) setThinkingStatus(statusSequence[idx])
                else clearInterval(interval)
            }, 1200)

            const result = await chatService.sendMessage({
                message: text.trim(),
                language: i18n.language,
                sessionId,
                location: currentLocation ?? undefined,
            })

            clearInterval(interval)
            setSessionId(result.session.id)

            const aiMsg: ChatMessage = {
                id: `ai-${Date.now()}`,
                sessionId: result.session.id,
                role: 'assistant',
                content: result.aiResponse.message,
                language: i18n.language,
                aiResponse: result.aiResponse,
                createdAt: new Date().toISOString(),
            }
            setMessages(prev => [...prev, aiMsg])
        } catch (err) {
            const e = err as { message?: string }
            setError(e.message || 'Failed to send message. Is the backend running?')
        } finally {
            setIsThinking(false)
        }
    }

    const handleSuggestion = (key: string) => {
        sendMessage(t(key))
    }

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            sendMessage(input)
        }
    }

    return (
        <motion.div {...pageTransition} className="min-h-screen bg-museum-bg flex flex-col pt-16">
            {/* Header */}
            <div className="bg-white border-b border-museum-border sticky top-16 z-20">
                <div className="section-container py-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-charcoal flex items-center justify-center">
                            <span className="text-white text-sm font-serif font-light">M</span>
                        </div>
                        <div>
                            <h1 className="font-medium text-charcoal text-sm">{t('chat.title')}</h1>
                            <p className="text-xs text-stone">{i18n.language.toUpperCase()} · {currentLocation?.city || 'Global'}</p>
                        </div>
                    </div>
                    <button
                        onClick={() => { setMessages([]); setSessionId(undefined) }}
                        className="btn-ghost text-xs gap-1.5"
                    >
                        <Plus size={14} />
                        {t('chat.newChat')}
                    </button>
                </div>
            </div>

            {/* Messages area */}
            <div className="flex-1 overflow-y-auto">
                <div className="section-container py-6 max-w-3xl">
                    {/* Empty state / welcome */}
                    {messages.length === 0 && (
                        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="text-center py-16">
                            <div className="w-16 h-16 rounded-full bg-charcoal flex items-center justify-center mx-auto mb-6">
                                <span className="text-white text-2xl font-serif font-light">M</span>
                            </div>
                            <h2 className="font-serif text-2xl text-charcoal mb-2">{t('chat.title')}</h2>
                            <p className="text-museum-muted text-sm mb-10">{t('chat.subtitle')}</p>

                            <div className="flex flex-wrap gap-2 justify-center">
                                {QUICK_SUGGESTIONS.map(s => (
                                    <button
                                        key={s.key}
                                        onClick={() => handleSuggestion(s.key)}
                                        className="flex items-center gap-2 px-4 py-2 rounded-full border border-museum-border bg-white text-sm text-charcoal hover:border-charcoal hover:bg-ivory transition-all duration-200"
                                    >
                                        <span>{s.emoji}</span>
                                        {t(s.key)}
                                    </button>
                                ))}
                            </div>
                        </motion.div>
                    )}

                    {/* Message list */}
                    <div className="space-y-6">
                        <AnimatePresence>
                            {messages.map(msg => (
                                <MessageBubble key={msg.id} msg={msg} />
                            ))}
                        </AnimatePresence>

                        {/* Thinking indicator */}
                        <AnimatePresence>
                            {isThinking && <ThinkingIndicator status={thinkingStatus} />}
                        </AnimatePresence>

                        {/* Error */}
                        <AnimatePresence>
                            {error && (
                                <motion.div
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 1 }}
                                    exit={{ opacity: 0 }}
                                    className="text-center py-4"
                                >
                                    <p className="text-sm text-red-500">{error}</p>
                                    <button onClick={() => setError(null)} className="text-xs text-stone underline mt-1">{t('common.close')}</button>
                                </motion.div>
                            )}
                        </AnimatePresence>

                        <div ref={messagesEndRef} />
                    </div>
                </div>
            </div>

            {/* Input */}
            <div className="bg-white border-t border-museum-border sticky bottom-0">
                <div className="section-container py-4 max-w-3xl">
                    <div className="flex items-end gap-3">
                        <div className="flex-1 relative">
                            <textarea
                                value={input}
                                onChange={e => setInput(e.target.value)}
                                onKeyDown={handleKeyDown}
                                placeholder={t('chat.placeholder')}
                                rows={1}
                                className="w-full resize-none rounded-2xl border border-museum-border bg-museum-bg px-4 py-3 text-sm text-charcoal placeholder:text-stone outline-none focus:border-gold/50 transition-colors max-h-40"
                                disabled={isThinking}
                                style={{ minHeight: '48px' }}
                            />
                        </div>
                        <button
                            onClick={() => sendMessage(input)}
                            disabled={!input.trim() || isThinking}
                            className="flex-shrink-0 w-12 h-12 rounded-xl bg-charcoal text-white flex items-center justify-center transition-all hover:bg-charcoal-800 disabled:opacity-40 disabled:cursor-not-allowed"
                            aria-label={t('chat.send')}
                        >
                            {isThinking ? (
                                <Loader2 size={18} className="animate-spin" />
                            ) : (
                                <Send size={18} />
                            )}
                        </button>
                    </div>
                </div>
            </div>
        </motion.div>
    )
}
