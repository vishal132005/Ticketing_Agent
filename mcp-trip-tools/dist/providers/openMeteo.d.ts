export interface WeatherForecastResult {
    date: string;
    temperature: number;
    weather_code: number;
    precipitation_probability: number;
    summary: string;
}
/**
 * Fetch weather forecast using Open-Meteo API
 */
export declare function fetchWeatherForecast(lat: number, lng: number, dateStr: string): Promise<WeatherForecastResult>;
