import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'

import { getNearbyPlacesSchema, handleGetNearbyPlaces } from './tools/nearbyPlaces.js'
import { getWalkingDirectionsSchema, handleGetWalkingDirections } from './tools/directions.js'
import { getWeatherForecastSchema, handleGetWeatherForecast } from './tools/weather.js'

// Initialize MCP Server
const server = new McpServer({
  name: 'mcp-trip-tools',
  version: '1.0.0',
})

// Register tool 1: get_nearby_places
server.tool(
  'get_nearby_places',
  'Find nearby restaurants, cafes, parking, or attractions around a latitude/longitude point using OpenStreetMap Overpass (with optional Google Places fallback).',
  getNearbyPlacesSchema,
  handleGetNearbyPlaces
)

// Register tool 2: get_walking_directions
server.tool(
  'get_walking_directions',
  'Get estimated walking distance (meters) and duration (minutes) between origin and destination coordinates using OSRM public foot routing.',
  getWalkingDirectionsSchema,
  handleGetWalkingDirections
)

// Register tool 3: get_weather_forecast
server.tool(
  'get_weather_forecast',
  'Get weather forecast for a specific location and date (YYYY-MM-DD) using Open-Meteo.',
  getWeatherForecastSchema,
  handleGetWeatherForecast
)

async function main() {
  const transport = new StdioServerTransport()
  await server.connect(transport)
  console.error('[mcp-trip-tools] MCP Server running on stdio')
}

main().catch((err) => {
  console.error('[mcp-trip-tools] Server error:', err)
  process.exit(1)
})
