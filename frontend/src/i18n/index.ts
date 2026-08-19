import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import LanguageDetector from 'i18next-browser-languagedetector'

import en from './locales/en/translation.json'
import hi from './locales/hi/translation.json'
import mr from './locales/mr/translation.json'
import fr from './locales/fr/translation.json'

i18n
    .use(LanguageDetector)
    .use(initReactI18next)
    .init({
        resources: {
            en: { translation: en },
            hi: { translation: hi },
            mr: { translation: mr },
            fr: { translation: fr },
        },
        fallbackLng: 'en',
        supportedLngs: ['en', 'hi', 'mr', 'fr'],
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
