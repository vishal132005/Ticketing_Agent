export type LanguageDir = 'ltr' | 'rtl'
export type LanguageRegion = 'INDIA' | 'GLOBAL'

export interface LanguageDef {
    code: string
    nativeName: string
    englishName: string
    dir: LanguageDir
    region: LanguageRegion
}

export const SUPPORTED_LANGUAGES: LanguageDef[] = [
    // INDIA
    { code: 'en', nativeName: 'English', englishName: 'English', dir: 'ltr', region: 'INDIA' },
    { code: 'hi', nativeName: 'हिन्दी', englishName: 'Hindi', dir: 'ltr', region: 'INDIA' },
    { code: 'mr', nativeName: 'मराठी', englishName: 'Marathi', dir: 'ltr', region: 'INDIA' },
    { code: 'bn', nativeName: 'বাংলা', englishName: 'Bengali', dir: 'ltr', region: 'INDIA' },
    { code: 'gu', nativeName: 'ગુજરાતી', englishName: 'Gujarati', dir: 'ltr', region: 'INDIA' },
    { code: 'ta', nativeName: 'தமிழ்', englishName: 'Tamil', dir: 'ltr', region: 'INDIA' },
    { code: 'te', nativeName: 'తెలుగు', englishName: 'Telugu', dir: 'ltr', region: 'INDIA' },
    { code: 'kn', nativeName: 'ಕನ್ನಡ', englishName: 'Kannada', dir: 'ltr', region: 'INDIA' },
    { code: 'ml', nativeName: 'മലയാളം', englishName: 'Malayalam', dir: 'ltr', region: 'INDIA' },
    { code: 'pa', nativeName: 'ਪੰਜਾਬੀ', englishName: 'Punjabi', dir: 'ltr', region: 'INDIA' },
    { code: 'ur', nativeName: 'اردو', englishName: 'Urdu', dir: 'rtl', region: 'INDIA' },

    // GLOBAL
    { code: 'fr', nativeName: 'Français', englishName: 'French', dir: 'ltr', region: 'GLOBAL' },
    { code: 'es', nativeName: 'Español', englishName: 'Spanish', dir: 'ltr', region: 'GLOBAL' },
    { code: 'de', nativeName: 'Deutsch', englishName: 'German', dir: 'ltr', region: 'GLOBAL' },
    { code: 'it', nativeName: 'Italiano', englishName: 'Italian', dir: 'ltr', region: 'GLOBAL' },
    { code: 'pt', nativeName: 'Português', englishName: 'Portuguese', dir: 'ltr', region: 'GLOBAL' },
    { code: 'ar', nativeName: 'العربية', englishName: 'Arabic', dir: 'rtl', region: 'GLOBAL' },
    { code: 'ru', nativeName: 'Русский', englishName: 'Russian', dir: 'ltr', region: 'GLOBAL' },
    { code: 'zh', nativeName: '简体中文', englishName: 'Chinese Simplified', dir: 'ltr', region: 'GLOBAL' },
    { code: 'ja', nativeName: '日本語', englishName: 'Japanese', dir: 'ltr', region: 'GLOBAL' },
    { code: 'ko', nativeName: '한국어', englishName: 'Korean', dir: 'ltr', region: 'GLOBAL' },
]

export const SUPPORTED_LANGUAGE_CODES = SUPPORTED_LANGUAGES.map(l => l.code) as [string, ...string[]]
