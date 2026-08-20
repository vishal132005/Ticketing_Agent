import { z } from 'zod';
export declare const getNearbyPlacesSchema: {
    latitude: z.ZodNumber;
    longitude: z.ZodNumber;
    radius_meters: z.ZodDefault<z.ZodOptional<z.ZodNumber>>;
    category: z.ZodOptional<z.ZodEnum<["restaurant", "cafe", "parking", "attraction"]>>;
};
export declare function handleGetNearbyPlaces(args: {
    latitude: number;
    longitude: number;
    radius_meters?: number;
    category?: 'restaurant' | 'cafe' | 'parking' | 'attraction';
}): Promise<{
    content: {
        type: "text";
        text: string;
    }[];
}>;
