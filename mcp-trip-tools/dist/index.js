"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const mcp_js_1 = require("@modelcontextprotocol/sdk/server/mcp.js");
const stdio_js_1 = require("@modelcontextprotocol/sdk/server/stdio.js");
const nearbyPlaces_js_1 = require("./tools/nearbyPlaces.js");
const directions_js_1 = require("./tools/directions.js");
const weather_js_1 = require("./tools/weather.js");
// Initialize MCP Server
const server = new mcp_js_1.McpServer({
    name: 'mcp-trip-tools',
    version: '1.0.0',
});
// Register tool 1: get_nearby_places
server.tool('get_nearby_places', 'Find nearby restaurants, cafes, parking, or attractions around a latitude/longitude point using OpenStreetMap Overpass (with optional Google Places fallback).', nearbyPlaces_js_1.getNearbyPlacesSchema, nearbyPlaces_js_1.handleGetNearbyPlaces);
// Register tool 2: get_walking_directions
server.tool('get_walking_directions', 'Get estimated walking distance (meters) and duration (minutes) between origin and destination coordinates using OSRM public foot routing.', directions_js_1.getWalkingDirectionsSchema, directions_js_1.handleGetWalkingDirections);
// Register tool 3: get_weather_forecast
server.tool('get_weather_forecast', 'Get weather forecast for a specific location and date (YYYY-MM-DD) using Open-Meteo.', weather_js_1.getWeatherForecastSchema, weather_js_1.handleGetWeatherForecast);
async function main() {
    const transport = new stdio_js_1.StdioServerTransport();
    await server.connect(transport);
    console.error('[mcp-trip-tools] MCP Server running on stdio');
}
main().catch((err) => {
    console.error('[mcp-trip-tools] Server error:', err);
    process.exit(1);
});
