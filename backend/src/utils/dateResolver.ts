/**
 * Deterministic Date Resolver for MUSE
 * Resolves natural language date phrases relative to the current runtime server date.
 * Timezone: Asia/Kolkata (IST) by default.
 */

export interface RuntimeDateContext {
    currentDate: string       // YYYY-MM-DD
    currentDateTime: string   // ISO 8601
    currentTime: string       // HH:MM
    timezone: string          // e.g. 'Asia/Kolkata'
    locale: string            // 'en-IN'
}

const DEFAULT_TIMEZONE = 'Asia/Kolkata'
const DEFAULT_LOCALE = 'en-IN'

/**
 * Get current date & time in the specified timezone (default Asia/Kolkata)
 */
export function getRuntimeDateContext(timezone = DEFAULT_TIMEZONE, locale = DEFAULT_LOCALE): RuntimeDateContext {
    const now = new Date()

    // Format parts in given timezone
    const formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    })
    const currentDate = formatter.format(now) // YYYY-MM-DD in en-CA

    const timeFormatter = new Intl.DateTimeFormat('en-GB', {
        timeZone: timezone,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    })
    const currentTime = timeFormatter.format(now) // HH:MM

    return {
        currentDate,
        currentDateTime: now.toISOString(),
        currentTime,
        timezone,
        locale,
    }
}

/**
 * Format a YYYY-MM-DD string into "DD Month YYYY" (e.g., "20 August 2026")
 */
export function formatDisplayDate(dateStr: string, timezone = DEFAULT_TIMEZONE): string {
    try {
        const [year, month, day] = dateStr.split('-').map(Number)
        if (!year || !month || !day) return dateStr
        const d = new Date(Date.UTC(year, month - 1, day, 12, 0, 0))
        return new Intl.DateTimeFormat('en-GB', {
            timeZone: timezone,
            day: 'numeric',
            month: 'long',
            year: 'numeric',
        }).format(d)
    } catch {
        return dateStr
    }
}

/**
 * Deterministically resolves common relative and natural date phrases to YYYY-MM-DD.
 * Returns null if phrase cannot be deterministically resolved.
 */
export function resolveDatePhrase(phrase: string, refDateStr?: string): string | null {
    if (!phrase || typeof phrase !== 'string') return null
    const cleaned = phrase.trim().toLowerCase()

    const todayStr = refDateStr ?? getRuntimeDateContext().currentDate
    const [refY, refM, refD] = todayStr.split('-').map(Number)
    const baseDate = new Date(Date.UTC(refY, refM - 1, refD, 12, 0, 0))

    // 1. Direct YYYY-MM-DD
    const isoMatch = cleaned.match(/^(\d{4})-(\d{2})-(\d{2})$/)
    if (isoMatch) return cleaned

    // 2. DD/MM/YYYY or DD-MM-YYYY
    const dmyMatch = cleaned.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
    if (dmyMatch) {
        const d = dmyMatch[1].padStart(2, '0')
        const m = dmyMatch[2].padStart(2, '0')
        const y = dmyMatch[3]
        return `${y}-${m}-${d}`
    }

    // 3. "today" / "आज" / "आजचा"
    if (cleaned === 'today' || cleaned === 'आज' || cleaned === 'आजचा' || cleaned === "aujourd'hui") {
        return todayStr
    }

    // 4. "tomorrow" / "कल" / "उद्या" / "demain"
    if (cleaned === 'tomorrow' || cleaned === 'कल' || cleaned === 'उद्या' || cleaned === 'demain') {
        const tomorrow = new Date(baseDate)
        tomorrow.setUTCDate(tomorrow.getUTCDate() + 1)
        return tomorrow.toISOString().slice(0, 10)
    }

    // 5. "day after tomorrow" / "परसों" / "परवा"
    if (cleaned === 'day after tomorrow' || cleaned === 'day after' || cleaned === 'परसों' || cleaned === 'परवा') {
        const dayAfter = new Date(baseDate)
        dayAfter.setUTCDate(dayAfter.getUTCDate() + 2)
        return dayAfter.toISOString().slice(0, 10)
    }

    // 6. Day of week (e.g. "this sunday", "next sunday", "sunday", "on friday")
    const daysOfWeek = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
    for (let targetDay = 0; targetDay < 7; targetDay++) {
        const dayName = daysOfWeek[targetDay]
        if (cleaned.includes(dayName)) {
            const currentDay = baseDate.getUTCDay()
            let diff = targetDay - currentDay
            if (cleaned.includes('next')) {
                diff += 7
            } else if (diff <= 0) {
                // If the day has already passed this week, advance to next week
                diff += 7
            }
            const targetDate = new Date(baseDate)
            targetDate.setUTCDate(targetDate.getUTCDate() + diff)
            return targetDate.toISOString().slice(0, 10)
        }
    }

    // 7. Month name patterns e.g. "20 august", "august 20", "20th august 2026"
    const months = [
        'january', 'february', 'march', 'april', 'may', 'june',
        'july', 'august', 'september', 'october', 'november', 'december'
    ]
    const shortMonths = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

    for (let mIdx = 0; mIdx < 12; mIdx++) {
        const mFull = months[mIdx]
        const mShort = shortMonths[mIdx]
        if (cleaned.includes(mFull) || cleaned.includes(mShort)) {
            // Find day number
            const dayMatch = cleaned.match(/\b(\d{1,2})(?:st|nd|rd|th)?\b/)
            if (dayMatch) {
                const dayNum = parseInt(dayMatch[1], 10)
                // Find year or use current reference year
                const yearMatch = cleaned.match(/\b(20\d{2})\b/)
                const yearNum = yearMatch ? parseInt(yearMatch[1], 10) : refY
                const mStr = String(mIdx + 1).padStart(2, '0')
                const dStr = String(dayNum).padStart(2, '0')
                return `${yearNum}-${mStr}-${dStr}`
            }
        }
    }

    return null
}
