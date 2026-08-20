export interface WalkingDirectionsResult {
    distance_meters: number;
    duration_minutes: number;
    summary?: string;
}
/**
 * Fetch walking directions using free public OSRM foot routing engine
 */
export declare function fetchWalkingDirections(originLat: number, originLng: number, destLat: number, destLng: number): Promise<WalkingDirectionsResult>;
