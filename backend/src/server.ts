import { env } from './config/env'
import app from './app'

const server = app.listen(env.port, () => {
    console.log(`[MUSE] Backend running on http://localhost:${env.port}`)
    console.log(`[MUSE] Environment: ${env.nodeEnv}`)
    console.log(`[MUSE] CORS origin: ${env.frontendUrl}`)
})

server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
        console.error(`[MUSE] Port ${env.port} is already in use`)
    } else {
        console.error('[MUSE] Server error:', err)
    }
    process.exit(1)
})

process.on('SIGTERM', () => {
    console.log('[MUSE] SIGTERM received — shutting down gracefully')
    server.close(() => process.exit(0))
})

process.on('unhandledRejection', (reason) => {
    console.error('[MUSE] Unhandled rejection:', reason)
})
