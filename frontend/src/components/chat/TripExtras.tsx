import React from 'react'
import { TripExtras } from '../../types'
import { Utensils, Coffee, MapPin, Compass, Sun, CloudRain } from 'lucide-react'

interface TripExtrasProps {
  extras: TripExtras
}

export const TripExtrasCard: React.FC<TripExtrasProps> = ({ extras }) => {
  const { nearbyPlaces, weather } = extras

  if (!nearbyPlaces?.length && !weather) return null

  const getCategoryIcon = (cat: string) => {
    switch (cat) {
      case 'cafe':
        return <Coffee className="w-4 h-4 text-amber-400" />
      case 'restaurant':
        return <Utensils className="w-4 h-4 text-emerald-400" />
      case 'parking':
        return <MapPin className="w-4 h-4 text-blue-400" />
      default:
        return <Compass className="w-4 h-4 text-purple-400" />
    }
  }

  return (
    <div className="mt-4 p-4 rounded-xl bg-slate-900/90 border border-slate-800 text-slate-100 shadow-xl backdrop-blur-md">
      <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-3">
        <h4 className="text-sm font-semibold tracking-wide text-amber-300 flex items-center gap-2">
          <span>✨ Complete Your Visit — Local Extras</span>
        </h4>
        {weather && (
          <div className="flex items-center gap-1.5 text-xs bg-slate-800/80 px-2.5 py-1 rounded-full text-slate-300 border border-slate-700">
            {weather.precipitationProbability > 40 ? (
              <CloudRain className="w-3.5 h-3.5 text-blue-400" />
            ) : (
              <Sun className="w-3.5 h-3.5 text-amber-400" />
            )}
            <span>{weather.summary}</span>
          </div>
        )}
      </div>

      {nearbyPlaces.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {nearbyPlaces.map((place, idx) => (
            <div
              key={idx}
              className="p-2.5 rounded-lg bg-slate-800/50 hover:bg-slate-800 transition-colors border border-slate-800/80 flex items-start gap-3"
            >
              <div className="mt-0.5 p-1.5 rounded-md bg-slate-900 border border-slate-700">
                {getCategoryIcon(place.category)}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <h5 className="text-xs font-semibold text-slate-200 truncate">{place.name}</h5>
                  <span className="text-[10px] text-emerald-400 bg-emerald-950/60 px-1.5 py-0.5 rounded border border-emerald-800/50">
                    {place.walkingMinutes} min walk
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 truncate mt-0.5">
                  {place.address ?? `${place.category} • ${place.distanceMeters}m away`}
                </p>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-slate-400">No additional nearby places found.</p>
      )}
    </div>
  )
}
