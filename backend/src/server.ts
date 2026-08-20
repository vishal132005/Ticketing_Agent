import { env } from './config/env'
import app from './app'
import { initMcpClient, closeMcpClient } from './ai/mcpClient'

const server = app.listen(env.port, async () => {
    console.log(`[MUSE] Backend running on http://localhost:${env.port}`)
    console.log(`[MUSE] Environment: ${env.nodeEnv}`)
    console.log(`[MUSE] CORS origin: ${env.frontendUrl}`)

    // Initialize MCP Client session asynchronously
    await initMcpClient().catch((err) => {
        console.warn('[MUSE] MCP Client init failed during startup:', err)
    })
})

server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
        console.error(`[MUSE] Port ${env.port} is already in use`)
    } else {
        console.error('[MUSE] Server error:', err)
    }
    process.exit(1)
})

const gracefulShutdown = async () => {
    console.log('[MUSE] Graceful shutdown initiated...')
    await closeMcpClient().catch(() => {})
    server.close(() => process.exit(0))
}

process.on('SIGTERM', gracefulShutdown)
process.on('SIGINT', gracefulShutdown)

process.on('unhandledRejection', (reason) => {
    console.error('[MUSE] Unhandled rejection:', reason)
})

