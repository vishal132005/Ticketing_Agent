"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.fetchWalkingDirections = fetchWalkingDirections;
const axios_1 = __importDefault(require("axios"));
/**
 * Fetch walking directions using free public OSRM foot routing engine
 */
async function fetchWalkingDirections(originLat, originLng, destLat, destLng) {
    const osrmUrl = `http://router.project-osrm.org/route/v1/foot/${originLng},${originLat};${destLng},${destLat}?overview=false`;
    try {
        const response = await axios_1.default.get(osrmUrl, { timeout: 6000 });
        const route = response.data?.routes?.[0];
        if (route) {
            const distanceMeters = Math.round(route.distance);
            const durationMinutes = Math.round(route.duration / 60);
            return {
                distance_meters: distanceMeters,
                duration_minutes: durationMinutes,
                summary: `Approx. ${distanceMeters} meters (${durationMinutes} min walk)`,
            };
        }
    }
    catch (err) {
        console.warn('[MCP OSRM] OSRM public route failed, using linear estimate fallback:', err instanceof Error ? err.message : err);
    }
    // Fallback linear distance calculation (Haversine * 1.3 for walking route curvature)
    const R = 6371000;
    const dLat = ((destLat - originLat) * Math.PI) / 180;
    const dLon = ((destLng - originLng) * Math.PI) / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos((originLat * Math.PI) / 180) *
            Math.cos((destLat * Math.PI) / 180) *
            Math.sin(dLon / 2) *
            Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const straightDist = R * c;
    const estimatedDist = Math.round(straightDist * 1.3);
    const estimatedMinutes = Math.max(1, Math.round(estimatedDist / 80)); // Average 80 meters per minute walking speed
    return {
        distance_meters: estimatedDist,
        duration_minutes: estimatedMinutes,
        summary: `Estimated ${estimatedDist} meters (${estimatedMinutes} min walk)`,
    };
}
