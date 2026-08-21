// @ts-ignore
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
// @ts-ignore
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import path from 'path'

export interface TripExtraPlace {
  name: string
  category: 'restaurant' | 'cafe' | 'parking' | 'attraction'
  distanceMeters: number
  walkingMinutes: number
  rating?: number
  address?: string
  openingHours?: string
}

export interface TripExtraWeather {
  date: string
  temperature: number
  summary: string
  precipitationProbability: number
}

export interface TripExtrasResult {
  nearbyPlaces: TripExtraPlace[]
  weather?: TripExtraWeather
}

let mcpClient: Client | null = null
let transport: StdioClientTransport | null = null
let isConnected = false

/**
 * Initialize MCP Client session during backend startup
 */
export async function initMcpClient(): Promise<void> {
  if (isConnected && mcpClient) return

  try {
    const serverPath = path.resolve(__dirname, '../../../mcp-trip-tools/dist/index.js')

    transport = new StdioClientTransport({
      command: 'node',
      args: [serverPath],
    })

    mcpClient = new Client(
      {
        name: 'muse-backend-client',
        version: '1.0.0',
      },
      {
        capabilities: {},
      }
    )

    await mcpClient.connect(transport)
    isConnected = true
    console.log('[MUSE MCP Client] Connected successfully to mcp-trip-tools')
  } catch (err) {
    console.error('[MUSE MCP Client] Failed to connect to mcp-trip-tools:', err instanceof Error ? err.message : err)
    isConnected = false
    mcpClient = null
    transport = null
  }
}

/**
 * Gracefully close MCP Client session during application shutdown
 */
export async function closeMcpClient(): Promise<void> {
  if (mcpClient && isConnected) {
    try {
      await mcpClient.close()
      console.log('[MUSE MCP Client] Connection closed cleanly')
    } catch (err) {
      console.error('[MUSE MCP Client] Error closing connection:', err)
    } finally {
      isConnected = false
      mcpClient = null
      transport = null
    }
  }
}

/**
 * Plan Trip Extras using MCP tools
 * Fails gracefully — if MCP is down, returns null and logs error
 */
export async function planTripExtras(input: {
  lat: number
  lng: number
  date?: string
}): Promise<TripExtrasResult | null> {
  if (!isConnected || !mcpClient) {
    console.warn('[MUSE MCP Client] MCP client not connected — skipping trip extras')
    return null
  }

  try {
    const date = input.date ?? new Date().toISOString().split('T')[0]!

    const timeoutMs = 8_000
    const withTimeout = <T>(p: Promise<T>, name: string): Promise<T> =>
      Promise.race([
        p,
        new Promise<T>((_, reject) =>
          setTimeout(() => reject(new Error(`MCP tool "${name}" timed out after ${timeoutMs}ms`)), timeoutMs)
        ),
      ])

    // Call MCP get_nearby_places tool with timeout
    const nearbyPlacesRes: any = await withTimeout(
      mcpClient.callTool({
        name: 'get_nearby_places',
        arguments: {
          latitude: input.lat,
          longitude: input.lng,
          radius_meters: 1000,
        },
      }),
      'get_nearby_places'
    )

    // Call MCP get_weather_forecast tool with timeout
    const weatherRes: any = await withTimeout(
      mcpClient.callTool({
        name: 'get_weather_forecast',
        arguments: {
          latitude: input.lat,
          longitude: input.lng,
          date,
        },
      }),
      'get_weather_forecast'
    )

    let rawPlaces: Array<{
      name: string
      category: 'restaurant' | 'cafe' | 'parking' | 'attraction'
      distance: number
      latitude: number
      longitude: number
      rating?: number
      address?: string
      opening_hours?: string
    }> = []

    if (nearbyPlacesRes.content && Array.isArray(nearbyPlacesRes.content)) {
      const textContent = nearbyPlacesRes.content.find((c: any) => c.type === 'text') as { text: string } | undefined
      if (textContent?.text) {
        try {
          rawPlaces = JSON.parse(textContent.text)
        } catch {
          rawPlaces = []
        }
      }
    }

    // Select 2-3 diverse results (e.g. 1 cafe, 1 restaurant, 1 attraction)
    const selectedCategories = new Set<string>()
    const chosenPlaces: TripExtraPlace[] = []

    for (const p of rawPlaces) {
      if (chosenPlaces.length >= 3) break
      if (!selectedCategories.has(p.category)) {
        selectedCategories.add(p.category)
        const walkingMinutes = Math.max(1, Math.round(p.distance / 80))
        chosenPlaces.push({
          name: p.name,
          category: p.category,
          distanceMeters: p.distance,
          walkingMinutes,
          rating: p.rating,
          address: p.address,
          openingHours: p.opening_hours,
        })
      }
    }

    // Parse weather forecast
    let weather: TripExtraWeather | undefined = undefined
    if (weatherRes.content && Array.isArray(weatherRes.content)) {
      const textContent = weatherRes.content.find((c: any) => c.type === 'text') as { text: string } | undefined
      if (textContent?.text) {
        try {
          const wData = JSON.parse(textContent.text)
          weather = {
            date: wData.date,
            temperature: wData.temperature,
            summary: wData.summary,
            precipitationProbability: wData.precipitation_probability,
          }
        } catch {
          weather = undefined
        }
      }
    }

    return {
      nearbyPlaces: chosenPlaces,
      weather,
    }
  } catch (err) {
    console.error('[MUSE MCP Client] Error fetching trip extras via MCP:', err instanceof Error ? err.message : err)
    return null
  }
}
