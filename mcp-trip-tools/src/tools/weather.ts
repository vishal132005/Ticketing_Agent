import { z } from 'zod'
import { fetchWeatherForecast } from '../providers/openMeteo.js'

export const getWeatherForecastSchema = {
  latitude: z.number().describe('Latitude of target location'),
  longitude: z.number().describe('Longitude of target location'),
  date: z.string().describe('Date in YYYY-MM-DD format'),
}

export async function handleGetWeatherForecast(args: {
  latitude: number
  longitude: number
  date: string
}) {
  const weather = await fetchWeatherForecast(args.latitude, args.longitude, args.date)

  return {
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify(weather, null, 2),
      },
    ],
  }
}
