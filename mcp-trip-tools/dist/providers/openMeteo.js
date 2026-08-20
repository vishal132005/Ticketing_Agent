"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.fetchWeatherForecast = fetchWeatherForecast;
const axios_1 = __importDefault(require("axios"));
/**
 * Interpret WMO Weather Interpretation Codes
 */
function getWeatherSummary(code) {
    if (code === 0)
        return 'Clear sky';
    if (code === 1 || code === 2 || code === 3)
        return 'Partly cloudy';
    if (code >= 45 && code <= 48)
        return 'Foggy';
    if (code >= 51 && code <= 55)
        return 'Light drizzle';
    if (code >= 61 && code <= 65)
        return 'Rain showers';
    if (code >= 71 && code <= 77)
        return 'Snow';
    if (code >= 80 && code <= 82)
        return 'Rain showers';
    if (code >= 95 && code <= 99)
        return 'Thunderstorm';
    return 'Fair weather';
}
/**
 * Fetch weather forecast using Open-Meteo API
 */
async function fetchWeatherForecast(lat, lng, dateStr) {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&daily=weather_code,temperature_2m_max,precipitation_probability_max&timezone=auto`;
    try {
        const response = await axios_1.default.get(url, { timeout: 6000 });
        const daily = response.data?.daily;
        if (daily && daily.time && Array.isArray(daily.time)) {
            const idx = daily.time.indexOf(dateStr);
            const targetIdx = idx !== -1 ? idx : 0; // Default to today if date not found in range
            const temp = daily.temperature_2m_max?.[targetIdx] ?? 28;
            const code = daily.weather_code?.[targetIdx] ?? 0;
            const precip = daily.precipitation_probability_max?.[targetIdx] ?? 0;
            const codeDesc = getWeatherSummary(code);
            return {
                date: dateStr,
                temperature: Math.round(temp),
                weather_code: code,
                precipitation_probability: Math.round(precip),
                summary: `${codeDesc}, ${Math.round(temp)}°C with ${Math.round(precip)}% chance of rain`,
            };
        }
    }
    catch (err) {
        console.warn('[MCP Open-Meteo] Weather request failed, using deterministic fallback:', err instanceof Error ? err.message : err);
    }
    // Graceful deterministic fallback
    return {
        date: dateStr,
        temperature: 28,
        weather_code: 0,
        precipitation_probability: 10,
        summary: 'Pleasant weather, around 28°C',
    };
}
