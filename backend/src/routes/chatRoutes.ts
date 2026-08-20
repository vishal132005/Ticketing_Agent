import { Router } from 'express'
import { optionalAuth } from '../middleware/auth'
import { validateBody } from '../middleware/validate'
import {
    sendMessage,
    createChatSession,
    getChatSessions,
    getChatSession,
    sendMessageSchema,
} from '../controllers/chatController'

const router = Router()

// All chat routes use optionalAuth: it populates req.user when a valid JWT is
// present but never blocks unauthenticated users. Controllers decide what to
// expose based on req.user presence.
router.post('/sessions', optionalAuth, createChatSession)
router.get('/sessions', optionalAuth, getChatSessions)
router.get('/sessions/:sessionId', optionalAuth, getChatSession)
router.post('/message', optionalAuth, validateBody(sendMessageSchema), sendMessage)

export default router
