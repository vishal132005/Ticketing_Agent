import { z } from 'zod';
export declare const getWalkingDirectionsSchema: {
    origin_latitude: z.ZodNumber;
    origin_longitude: z.ZodNumber;
    destination_latitude: z.ZodNumber;
    destination_longitude: z.ZodNumber;
};
export declare function handleGetWalkingDirections(args: {
    origin_latitude: number;
    origin_longitude: number;
    destination_latitude: number;
    destination_longitude: number;
}): Promise<{
    content: {
        type: "text";
        text: string;
    }[];
}>;
