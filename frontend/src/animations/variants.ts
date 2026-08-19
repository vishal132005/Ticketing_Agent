import { Variants } from 'framer-motion'

// ─── Timing tokens aligned with CSS vars ─────────────
export const duration = {
    fast: 0.15,
    normal: 0.25,
    medium: 0.35,
    slow: 0.6,
    hero: 1.0,
}

export const ease = {
    out: [0.16, 1, 0.3, 1],
    inOut: [0.87, 0, 0.13, 1],
    in: [0.4, 0, 1, 1],
    spring: { type: 'spring', stiffness: 300, damping: 30 },
    springGentle: { type: 'spring', stiffness: 180, damping: 25 },
}

// ─── Page Transitions ─────────────────────────────────
export const pageTransition = {
    initial: { opacity: 0, y: 12 },
    animate: { opacity: 1, y: 0, transition: { duration: duration.medium, ease: ease.out } },
    exit: { opacity: 0, y: -8, transition: { duration: duration.normal, ease: ease.in } },
}

// ─── Fade Up ──────────────────────────────────────────
export const fadeUp: Variants = {
    hidden: { opacity: 0, y: 24 },
    visible: (delay = 0) => ({
        opacity: 1,
        y: 0,
        transition: { duration: duration.medium, ease: ease.out, delay },
    }),
}

export const fadeIn: Variants = {
    hidden: { opacity: 0 },
    visible: (delay = 0) => ({
        opacity: 1,
        transition: { duration: duration.normal, ease: ease.out, delay },
    }),
}

// ─── Stagger Container ────────────────────────────────
export const staggerContainer: Variants = {
    hidden: {},
    visible: {
        transition: {
            staggerChildren: 0.08,
            delayChildren: 0.1,
        },
    },
}

export const staggerItem: Variants = {
    hidden: { opacity: 0, y: 20 },
    visible: {
        opacity: 1,
        y: 0,
        transition: { duration: duration.medium, ease: ease.out },
    },
}

// ─── Scale In ─────────────────────────────────────────
export const scaleIn: Variants = {
    hidden: { opacity: 0, scale: 0.95 },
    visible: {
        opacity: 1,
        scale: 1,
        transition: { duration: duration.normal, ease: ease.out },
    },
}

// ─── Slide In ─────────────────────────────────────────
export const slideInLeft: Variants = {
    hidden: { opacity: 0, x: -30 },
    visible: {
        opacity: 1,
        x: 0,
        transition: { duration: duration.medium, ease: ease.out },
    },
    exit: { opacity: 0, x: 30, transition: { duration: duration.normal } },
}

export const slideInRight: Variants = {
    hidden: { opacity: 0, x: 30 },
    visible: {
        opacity: 1,
        x: 0,
        transition: { duration: duration.medium, ease: ease.out },
    },
    exit: { opacity: 0, x: -30, transition: { duration: duration.normal } },
}

// ─── Modal ────────────────────────────────────────────
export const modalOverlay: Variants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { duration: duration.normal } },
    exit: { opacity: 0, transition: { duration: duration.fast } },
}

export const modalContent: Variants = {
    hidden: { opacity: 0, scale: 0.96, y: 12 },
    visible: {
        opacity: 1,
        scale: 1,
        y: 0,
        transition: { duration: duration.normal, ease: ease.out },
    },
    exit: {
        opacity: 0,
        scale: 0.96,
        y: 8,
        transition: { duration: duration.fast },
    },
}

// ─── Drawer (mobile nav) ──────────────────────────────
export const drawer: Variants = {
    hidden: { x: '100%', opacity: 0 },
    visible: { x: 0, opacity: 1, transition: { duration: duration.medium, ease: ease.out } },
    exit: { x: '100%', opacity: 0, transition: { duration: duration.normal, ease: ease.in } },
}

// ─── Card Hover (used in MuseumCard) ──────────────────
export const cardHover = {
    rest: { y: 0, transition: { duration: duration.normal, ease: ease.out } },
    hover: { y: -4, transition: { duration: duration.normal, ease: ease.out } },
}

export const imageHover = {
    rest: { scale: 1, transition: { duration: duration.slow, ease: ease.out } },
    hover: { scale: 1.04, transition: { duration: duration.slow, ease: ease.out } },
}

// ─── Chat Message ─────────────────────────────────────
export const chatMessage: Variants = {
    hidden: { opacity: 0, y: 10 },
    visible: {
        opacity: 1,
        y: 0,
        transition: { duration: duration.normal, ease: ease.out },
    },
}

// ─── Trip Step Transition (AnimatePresence) ────────────
export const stepForward: Variants = {
    initial: { opacity: 0, x: 30 },
    animate: { opacity: 1, x: 0, transition: { duration: duration.medium, ease: ease.out } },
    exit: { opacity: 0, x: -30, transition: { duration: duration.normal, ease: ease.in } },
}

export const stepBackward: Variants = {
    initial: { opacity: 0, x: -30 },
    animate: { opacity: 1, x: 0, transition: { duration: duration.medium, ease: ease.out } },
    exit: { opacity: 0, x: 30, transition: { duration: duration.normal, ease: ease.in } },
}

// ─── List item (tool call status) ─────────────────────
export const listItem: Variants = {
    hidden: { opacity: 0, x: -10 },
    visible: (i = 0) => ({
        opacity: 1,
        x: 0,
        transition: { duration: duration.normal, ease: ease.out, delay: i * 0.06 },
    }),
}
