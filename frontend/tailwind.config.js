/** @type {import('tailwindcss').Config} */
export default {
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
    ],
    theme: {
        extend: {
            colors: {
                // Design tokens — museum-inspired palette
                charcoal: {
                    DEFAULT: '#1a1a1a',
                    50: '#f5f5f4',
                    100: '#e8e7e5',
                    200: '#d4d2ce',
                    300: '#b4b0a8',
                    400: '#8e8a80',
                    500: '#716d63',
                    600: '#5c5850',
                    700: '#4a4740',
                    800: '#3d3b35',
                    900: '#2e2c28',
                    950: '#1a1a1a',
                },
                ivory: {
                    DEFAULT: '#f8f4ef',
                    50: '#fdfcfb',
                    100: '#f8f4ef',
                    200: '#f0e9df',
                    300: '#e5d8c8',
                    400: '#d4c0a5',
                    500: '#c0a580',
                },
                gold: {
                    DEFAULT: '#b8860b',
                    light: '#d4a421',
                    dark: '#8b6508',
                    muted: '#c9a84c',
                },
                bronze: {
                    DEFAULT: '#8c6239',
                    light: '#a67c52',
                    dark: '#6b4c2b',
                },
                stone: {
                    DEFAULT: '#8a8278',
                    light: '#b5afa6',
                },
                museum: {
                    bg: '#f9f6f1',
                    surface: '#ffffff',
                    border: '#e8e1d9',
                    muted: '#6b6560',
                },
            },
            fontFamily: {
                sans: ['Inter', 'system-ui', 'sans-serif'],
                serif: ['Cormorant Garamond', 'Georgia', 'serif'],
                display: ['Cormorant Garamond', 'Georgia', 'serif'],
            },
            fontSize: {
                'hero': ['clamp(3rem, 8vw, 7rem)', { lineHeight: '0.95' }],
                'hero-sm': ['clamp(2rem, 5vw, 4rem)', { lineHeight: '1.05' }],
                'display': ['clamp(2.5rem, 5vw, 5rem)', { lineHeight: '1.0' }],
                'headline': ['clamp(1.75rem, 3vw, 2.75rem)', { lineHeight: '1.1' }],
            },
            letterSpacing: {
                widest: '0.25em',
                wider: '0.15em',
                tracking: '0.08em',
            },
            spacing: {
                '18': '4.5rem',
                '22': '5.5rem',
                '30': '7.5rem',
            },
            borderRadius: {
                'card': '0.75rem',
                'pill': '9999px',
            },
            boxShadow: {
                'card': '0 2px 20px rgba(0,0,0,0.06), 0 1px 4px rgba(0,0,0,0.04)',
                'card-hover': '0 8px 40px rgba(0,0,0,0.10), 0 2px 8px rgba(0,0,0,0.06)',
                'modal': '0 24px 64px rgba(0,0,0,0.18)',
                'nav': '0 1px 16px rgba(0,0,0,0.08)',
            },
            transitionTimingFunction: {
                'out-expo': 'cubic-bezier(0.16, 1, 0.3, 1)',
                'in-out-expo': 'cubic-bezier(0.87, 0, 0.13, 1)',
            },
            animation: {
                'fade-up': 'fadeUp 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards',
                'fade-in': 'fadeIn 0.4s ease forwards',
                'skeleton': 'skeleton 1.5s ease-in-out infinite',
            },
            keyframes: {
                fadeUp: {
                    '0%': { opacity: '0', transform: 'translateY(24px)' },
                    '100%': { opacity: '1', transform: 'translateY(0)' },
                },
                fadeIn: {
                    '0%': { opacity: '0' },
                    '100%': { opacity: '1' },
                },
                skeleton: {
                    '0%, 100%': { opacity: '1' },
                    '50%': { opacity: '0.5' },
                },
            },
            backdropBlur: {
                xs: '2px',
            },
        },
    },
    plugins: [],
}
