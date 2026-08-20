import { z } from 'zod';
export declare const getWeatherForecastSchema: {
    latitude: z.ZodNumber;
    longitude: z.ZodNumber;
    date: z.ZodString;
};
export declare function handleGetWeatherForecast(args: {
    latitude: number;
    longitude: number;
    date: string;
}): Promise<{
    content: {
        type: "text";
        text: string;
    }[];
}>;
