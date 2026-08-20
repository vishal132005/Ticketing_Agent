export interface PlaceResult {
    name: string;
    category: 'restaurant' | 'cafe' | 'parking' | 'attraction';
    distance: number;
    latitude: number;
    longitude: number;
    address?: string;
    opening_hours?: string;
    rating?: number;
}
/**
 * Fetch nearby places using OpenStreetMap Overpass with optional Google Places fallback/upgrade
 */
export declare function fetchNearbyPlaces(lat: number, lng: number, radiusMeters?: number, category?: 'restaurant' | 'cafe' | 'parking' | 'attraction'): Promise<PlaceResult[]>;
