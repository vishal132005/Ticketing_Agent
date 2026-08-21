import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { SUPPORTED_LANGUAGE_CODES } from '../lib/languages'

import en from './locales/en/translation.json'
import hi from './locales/hi/translation.json'
import mr from './locales/mr/translation.json'
import fr from './locales/fr/translation.json'

// Base resources
const resources: Record<string, any> = {
    en: { translation: en },
    hi: { translation: hi },
    mr: { translation: mr },
    fr: { translation: fr },
}

// Add empty translation blocks for all other supported languages
// so i18next doesn't throw warnings. Fallback handles missing keys.
SUPPORTED_LANGUAGE_CODES.forEach(code => {
    if (!resources[code]) {
        resources[code] = { translation: {} }
    }
})

i18n
    .use(LanguageDetector)
    .use(initReactI18next)
    .init({
        resources,
        fallbackLng: 'en',
        supportedLngs: SUPPORTED_LANGUAGE_CODES,
        detection: {
            order: ['localStorage', 'navigator'],
            caches: ['localStorage'],
            lookupLocalStorage: 'muse_language',
        },
        interpolation: {
            escapeValue: false,
        },
    })

export default i18n
