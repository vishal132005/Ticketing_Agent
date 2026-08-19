import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

// ─── Plugin Registration ───────────────────────────────
gsap.registerPlugin(ScrollTrigger)

// ─── Animation Eases ──────────────────────────────────
export const EASE_OUT_EXPO = 'power4.out'
export const EASE_IN_OUT = 'power3.inOut'
export const EASE_IN = 'power2.in'

// ─── Default ScrollTrigger config ─────────────────────
export const defaultScrollTrigger = {
    start: 'top 85%',
    end: 'bottom 15%',
    toggleActions: 'play none none none',
}

// ─── Fade Up with ScrollTrigger ───────────────────────
export function gsapFadeUp(
    targets: gsap.TweenTarget,
    options?: {
        delay?: number
        duration?: number
        distance?: number
        stagger?: number
        scrollTrigger?: ScrollTrigger.Vars
    }
) {
    const opts = {
        delay: 0,
        duration: 0.8,
        distance: 30,
        stagger: 0,
        ...options,
    }

    return gsap.from(targets, {
        opacity: 0,
        y: opts.distance,
        duration: opts.duration,
        delay: opts.delay,
        stagger: opts.stagger,
        ease: EASE_OUT_EXPO,
        scrollTrigger: opts.scrollTrigger,
    })
}

// ─── Stagger reveal ───────────────────────────────────
export function gsapStagger(
    container: string | Element,
    children: string,
    options?: {
        stagger?: number
        duration?: number
        delay?: number
        y?: number
        scrollTrigger?: ScrollTrigger.Vars
    }
) {
    const opts = {
        stagger: 0.08,
        duration: 0.7,
        delay: 0,
        y: 24,
        ...options,
    }

    return gsap.from(`${container} ${children}`, {
        opacity: 0,
        y: opts.y,
        duration: opts.duration,
        delay: opts.delay,
        stagger: opts.stagger,
        ease: EASE_OUT_EXPO,
        scrollTrigger: opts.scrollTrigger,
    })
}

// ─── Image Reveal (scale + fade) ──────────────────────
export function gsapImageReveal(
    target: gsap.TweenTarget,
    scrollTriggerVars?: ScrollTrigger.Vars
) {
    return gsap.from(target, {
        scale: 1.06,
        opacity: 0,
        duration: 1.2,
        ease: EASE_OUT_EXPO,
        scrollTrigger: scrollTriggerVars,
    })
}

// ─── Hero Load Timeline ───────────────────────────────
export function buildHeroTimeline(elements: {
    bg?: string | Element | null
    overlay?: string | Element | null
    logo?: string | Element | null
    heading?: string | Element | null
    words?: NodeList | Element[] | null
    subtitle?: string | Element | null
    actions?: string | Element | null
}) {
    const tl = gsap.timeline({ defaults: { ease: EASE_OUT_EXPO } })

    if (elements.bg) {
        tl.from(elements.bg, { opacity: 0, scale: 1.05, duration: 1.4 }, 0)
    }
    if (elements.overlay) {
        tl.from(elements.overlay, { opacity: 0, duration: 0.9 }, 0.1)
    }
    if (elements.logo) {
        tl.from(elements.logo, { opacity: 0, y: -16, duration: 0.7 }, 0.4)
    }
    if (elements.words) {
        tl.from(elements.words, { opacity: 0, y: 28, duration: 0.7, stagger: 0.07 }, 0.6)
    } else if (elements.heading) {
        tl.from(elements.heading, { opacity: 0, y: 28, duration: 0.7 }, 0.6)
    }
    if (elements.subtitle) {
        tl.from(elements.subtitle, { opacity: 0, y: 16, duration: 0.6 }, 0.85)
    }
    if (elements.actions) {
        tl.from(elements.actions, { opacity: 0, y: 20, duration: 0.6 }, 1.0)
    }

    return tl
}

// ─── Navbar Scroll Behavior ───────────────────────────
export function setupNavbarScroll(
    navEl: Element,
    {
        opaqueClass,
        threshold = 60,
    }: { opaqueClass: string; threshold?: number }
) {
    ScrollTrigger.create({
        start: `top -${threshold}`,
        onEnter: () => navEl.classList.add(opaqueClass),
        onLeaveBack: () => navEl.classList.remove(opaqueClass),
    })
}

// ─── Parallax helper ──────────────────────────────────
export function gsapParallax(
    target: gsap.TweenTarget,
    yPercent: number,
    trigger?: Element | string
) {
    return gsap.to(target, {
        yPercent,
        ease: 'none',
        scrollTrigger: {
            trigger: trigger ?? target as Element,
            start: 'top bottom',
            end: 'bottom top',
            scrub: true,
        },
    })
}

// ─── Cleanup helper ───────────────────────────────────
export function killScrollTriggers(context: gsap.Context | null) {
    if (context) context.revert()
    else ScrollTrigger.getAll().forEach(st => st.kill())
}

export { gsap, ScrollTrigger }
