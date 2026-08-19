import { Router } from 'express'
import { validateBody } from '../middleware/validate'
import { sendMessage, createChatSession, getChatSessions, getChatSession, sendMessageSchema } from '../controllers/chatController'

const router = Router()

router.post('/sessions', createChatSession)
router.get('/sessions', getChatSessions)
router.get('/sessions/:sessionId', getChatSession)
router.post('/message', validateBody(sendMessageSchema), sendMessage)

export default router
