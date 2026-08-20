"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getNearbyPlacesSchema = void 0;
exports.handleGetNearbyPlaces = handleGetNearbyPlaces;
const zod_1 = require("zod");
const overpass_js_1 = require("../providers/overpass.js");
exports.getNearbyPlacesSchema = {
    latitude: zod_1.z.number().describe('Latitude of the reference point (e.g. museum)'),
    longitude: zod_1.z.number().describe('Longitude of the reference point (e.g. museum)'),
    radius_meters: zod_1.z.number().optional().default(800).describe('Search radius in meters (default 800)'),
    category: zod_1.z.enum(['restaurant', 'cafe', 'parking', 'attraction']).optional().describe('Filter by category'),
};
async function handleGetNearbyPlaces(args) {
    const places = await (0, overpass_js_1.fetchNearbyPlaces)(args.latitude, args.longitude, args.radius_meters ?? 800, args.category);
    return {
        content: [
            {
                type: 'text',
                text: JSON.stringify(places, null, 2),
            },
        ],
    };
}
