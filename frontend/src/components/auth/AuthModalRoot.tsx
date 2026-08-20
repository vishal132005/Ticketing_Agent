/**
 * AuthModalRoot — mounted at app root in App.tsx.
 *
 * Reads isAuthModalOpen and closeAuthModal from AuthContext and renders
 * the AuthModal. This thin wrapper avoids importing AuthModal directly in
 * App.tsx (which is non-auth-specific) while keeping the modal accessible
 * from anywhere that calls openAuthModal().
 */
import { useAuth } from '@/contexts/AuthContext'
import AuthModal from './AuthModal'

export default function AuthModalRoot() {
    const { isAuthModalOpen, closeAuthModal } = useAuth()
    return <AuthModal isOpen={isAuthModalOpen} onClose={closeAuthModal} />
}
