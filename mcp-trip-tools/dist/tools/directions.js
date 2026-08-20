"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getWalkingDirectionsSchema = void 0;
exports.handleGetWalkingDirections = handleGetWalkingDirections;
const zod_1 = require("zod");
const osrm_js_1 = require("../providers/osrm.js");
exports.getWalkingDirectionsSchema = {
    origin_latitude: zod_1.z.number().describe('Origin latitude'),
    origin_longitude: zod_1.z.number().describe('Origin longitude'),
    destination_latitude: zod_1.z.number().describe('Destination latitude'),
    destination_longitude: zod_1.z.number().describe('Destination longitude'),
};
async function handleGetWalkingDirections(args) {
    const directions = await (0, osrm_js_1.fetchWalkingDirections)(args.origin_latitude, args.origin_longitude, args.destination_latitude, args.destination_longitude);
    return {
        content: [
            {
                type: 'text',
                text: JSON.stringify(directions, null, 2),
            },
        ],
    };
}
