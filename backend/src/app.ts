import express from 'express'
import helmet from 'helmet'
import cors from 'cors'
import rateLimit from 'express-rate-limit'
import { env } from './config/env'
import { errorHandler } from './middleware/errorHandler'

// ─── Routes ────────────────────────────────────────────
import healthRoutes from './routes/healthRoutes'
import museumRoutes from './routes/museumRoutes'
import locationRoutes from './routes/locationRoutes'
import routeRoutes from './routes/routeRoutes'
import tripRoutes from './routes/tripRoutes'
import chatRoutes from './routes/chatRoutes'
import bookingRoutes from './routes/bookingRoutes'
import paymentRoutes from './routes/paymentRoutes'
import adminRoutes from './routes/adminRoutes'

const app = express()

// ─── Security ──────────────────────────────────────────
app.use(helmet())
app.use(cors({
    origin: [env.frontendUrl, 'http://localhost:5173'],
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Razorpay-Signature'],
}))

// ─── Rate Limiting ─────────────────────────────────────
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 200,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: { code: 'RATE_LIMITED', message: 'Too many requests, please try again later.' } },
})

// Stricter limit for AI chat (expensive)
const chatLimiter = rateLimit({
    windowMs: 1 * 60 * 1000, // 1 minute
    max: 20,
    message: { error: { code: 'CHAT_RATE_LIMITED', message: 'Chat rate limit reached. Please wait a moment.' } },
})

app.use(limiter)
app.use(express.json({
    limit: '2mb',
    verify: (req: any, _res, buf) => {
        req.rawBody = buf
    },
}))
app.use(express.urlencoded({ extended: true }))

// ─── Routes ────────────────────────────────────────────
app.use('/api', healthRoutes)
app.use('/api/museums', museumRoutes)
app.use('/api/location', locationRoutes)
app.use('/api/routes', routeRoutes)
app.use('/api/trips', tripRoutes)
app.use('/api/chat', chatLimiter, chatRoutes)
app.use('/api/bookings', bookingRoutes)
app.use('/api/payments', paymentRoutes)
app.use('/api/admin', adminRoutes)

// ─── 404 ───────────────────────────────────────────────
app.use((_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } })
})

// ─── Error Handler ─────────────────────────────────────
app.use(errorHandler)

export default app
