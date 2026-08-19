import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react'
import type { LocationContext } from '@/types'
import { locationService } from '@/services/locationService'

interface LocationContextValue {
    currentLocation: LocationContext | null
    isLocating: boolean
    locationError: string | null
    requestLocation: () => Promise<void>
    clearLocation: () => void
}

const LocationCtx = createContext<LocationContextValue | null>(null)

export function LocationProvider({ children }: { children: React.ReactNode }) {
    const [currentLocation, setCurrentLocation] = useState<LocationContext | null>(null)
    const [isLocating, setIsLocating] = useState(false)
    const [locationError, setLocationError] = useState<string | null>(null)
    const abortRef = useRef(false)

    const requestLocation = useCallback(async () => {
        setIsLocating(true)
        setLocationError(null)
        abortRef.current = false
        try {
            const pos = await locationService.getCurrentPosition()
            if (abortRef.current) return
            const { latitude, longitude } = pos.coords
            const loc = await locationService.reverseGeocode(latitude, longitude)
            if (!abortRef.current) setCurrentLocation(loc)
        } catch (e) {
            if (!abortRef.current) {
                const msg = e instanceof GeolocationPositionError
                    ? e.code === 1 ? 'Location permission denied' : 'Unable to determine location'
                    : 'Location error'
                setLocationError(msg)
            }
        } finally {
            if (!abortRef.current) setIsLocating(false)
        }
    }, [])

    const clearLocation = useCallback(() => {
        abortRef.current = true
        setCurrentLocation(null)
        setLocationError(null)
    }, [])

    // Cleanup on unmount
    useEffect(() => () => { abortRef.current = true }, [])

    return (
        <LocationCtx.Provider value={{ currentLocation, isLocating, locationError, requestLocation, clearLocation }}>
            {children}
        </LocationCtx.Provider>
    )
}

export function useLocation() {
    const ctx = useContext(LocationCtx)
    if (!ctx) throw new Error('useLocation must be used within LocationProvider')
    return ctx
}
