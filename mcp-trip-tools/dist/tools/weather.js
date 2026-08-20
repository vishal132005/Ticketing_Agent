"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getWeatherForecastSchema = void 0;
exports.handleGetWeatherForecast = handleGetWeatherForecast;
const zod_1 = require("zod");
const openMeteo_js_1 = require("../providers/openMeteo.js");
exports.getWeatherForecastSchema = {
    latitude: zod_1.z.number().describe('Latitude of target location'),
    longitude: zod_1.z.number().describe('Longitude of target location'),
    date: zod_1.z.string().describe('Date in YYYY-MM-DD format'),
};
async function handleGetWeatherForecast(args) {
    const weather = await (0, openMeteo_js_1.fetchWeatherForecast)(args.latitude, args.longitude, args.date);
    return {
        content: [
            {
                type: 'text',
                text: JSON.stringify(weather, null, 2),
            },
        ],
    };
}
