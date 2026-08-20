import { z } from 'zod'
import { fetchWalkingDirections } from '../providers/osrm.js'

export const getWalkingDirectionsSchema = {
  origin_latitude: z.number().describe('Origin latitude'),
  origin_longitude: z.number().describe('Origin longitude'),
  destination_latitude: z.number().describe('Destination latitude'),
  destination_longitude: z.number().describe('Destination longitude'),
}

export async function handleGetWalkingDirections(args: {
  origin_latitude: number
  origin_longitude: number
  destination_latitude: number
  destination_longitude: number
}) {
  const directions = await fetchWalkingDirections(
    args.origin_latitude,
    args.origin_longitude,
    args.destination_latitude,
    args.destination_longitude
  )

  return {
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify(directions, null, 2),
      },
    ],
  }
}
