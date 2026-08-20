import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { Users, Ticket, IndianRupee, TrendingUp, Clock, Building2, RefreshCw } from 'lucide-react'
import { pageTransition } from '@/animations/variants'

interface AnalyticsData {
  totalBookings: number
  totalVisitors: number
  totalRevenue: number
  currency: string
  statusCounts: Record<string, number>
  visitorBreakdown: {
    adults: number
    students: number
    children: number
    seniors: number
  }
  popularMuseums: Array<{ museum_name: string; booking_count: number }>
  peakHours: string[]
}

export default function AdminDashboardPage() {
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchAnalytics = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/admin/analytics')
      if (!res.ok) throw new Error('Failed to load admin analytics')
      const data = await res.json()
      setAnalytics(data.analytics)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error loading analytics')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchAnalytics()
  }, [])

  return (
    <motion.div {...pageTransition} className="min-h-screen bg-slate-950 text-slate-100 pt-20 pb-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-800 pb-6">
          <div>
            <span className="text-xs uppercase tracking-widest font-semibold text-amber-400">Administration</span>
            <h1 className="text-3xl font-serif font-bold text-white mt-1">MUSE Operations & Analytics</h1>
            <p className="text-sm text-slate-400 mt-1">Real-time museum platform revenue, ticket volume, and visitor demographic intelligence.</p>
          </div>
          <button
            onClick={fetchAnalytics}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm font-medium text-slate-200 hover:bg-slate-800 hover:text-white transition-all w-fit"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-amber-400' : ''}`} />
            <span>Refresh Data</span>
          </button>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-950/60 border border-red-800/80 text-red-200 text-sm">
            {error}
          </div>
        )}

        {/* Key Metrics Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">Total Bookings</p>
              <h3 className="text-2xl font-bold text-white mt-1">{analytics?.totalBookings ?? 0}</h3>
              <span className="text-xs text-emerald-400 flex items-center gap-1 mt-1">
                <TrendingUp className="w-3 h-3" /> Active bookings
              </span>
            </div>
            <div className="p-3 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <Ticket className="w-6 h-6" />
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">Total Revenue</p>
              <h3 className="text-2xl font-bold text-white mt-1">₹{(analytics?.totalRevenue ?? 0).toLocaleString()}</h3>
              <span className="text-xs text-emerald-400 flex items-center gap-1 mt-1">
                <TrendingUp className="w-3 h-3" /> Transparent pricing
              </span>
            </div>
            <div className="p-3 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <IndianRupee className="w-6 h-6" />
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">Total Visitors</p>
              <h3 className="text-2xl font-bold text-white mt-1">{analytics?.totalVisitors ?? 0}</h3>
              <span className="text-xs text-slate-400 mt-1 block">Arbitrary group sizes</span>
            </div>
            <div className="p-3 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20">
              <Users className="w-6 h-6" />
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">Peak Hours</p>
              <h3 className="text-base font-bold text-white mt-1">{analytics?.peakHours?.[0] ?? '10:00 - 12:00'}</h3>
              <span className="text-xs text-amber-400 mt-1 block">Highest footfall slot</span>
            </div>
            <div className="p-3 rounded-xl bg-purple-500/10 text-purple-400 border border-purple-500/20">
              <Clock className="w-6 h-6" />
            </div>
          </div>
        </div>

        {/* Detailed Breakdown & Popular Museums */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Visitor Demographics */}
          <div className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-5">
            <h3 className="text-lg font-semibold text-white flex items-center gap-2">
              <Users className="w-5 h-5 text-amber-400" />
              <span>Visitor Demographics</span>
            </h3>
            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>Adults (General)</span>
                  <span className="font-semibold">{analytics?.visitorBreakdown.adults ?? 0}</span>
                </div>
                <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-amber-400 h-full rounded-full transition-all"
                    style={{ width: `${Math.min(100, ((analytics?.visitorBreakdown.adults ?? 0) / Math.max(1, analytics?.totalVisitors ?? 1)) * 100)}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>Students & Educational Groups</span>
                  <span className="font-semibold">{analytics?.visitorBreakdown.students ?? 0}</span>
                </div>
                <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-emerald-400 h-full rounded-full transition-all"
                    style={{ width: `${Math.min(100, ((analytics?.visitorBreakdown.students ?? 0) / Math.max(1, analytics?.totalVisitors ?? 1)) * 100)}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>Children (Under 12)</span>
                  <span className="font-semibold">{analytics?.visitorBreakdown.children ?? 0}</span>
                </div>
                <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-blue-400 h-full rounded-full transition-all"
                    style={{ width: `${Math.min(100, ((analytics?.visitorBreakdown.children ?? 0) / Math.max(1, analytics?.totalVisitors ?? 1)) * 100)}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>Seniors (60+)</span>
                  <span className="font-semibold">{analytics?.visitorBreakdown.seniors ?? 0}</span>
                </div>
                <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-purple-400 h-full rounded-full transition-all"
                    style={{ width: `${Math.min(100, ((analytics?.visitorBreakdown.seniors ?? 0) / Math.max(1, analytics?.totalVisitors ?? 1)) * 100)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Popular Museums Table */}
          <div className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-4">
            <h3 className="text-lg font-semibold text-white flex items-center gap-2">
              <Building2 className="w-5 h-5 text-amber-400" />
              <span>Top Museum Destinations</span>
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="text-[11px] uppercase tracking-wider text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-2.5 px-3">Museum</th>
                    <th className="py-2.5 px-3 text-right">Bookings</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {analytics?.popularMuseums && analytics.popularMuseums.length > 0 ? (
                    analytics.popularMuseums.map((m, idx) => (
                      <tr key={idx} className="hover:bg-slate-800/40 transition-colors">
                        <td className="py-3 px-3 font-medium text-white">{m.museum_name}</td>
                        <td className="py-3 px-3 text-right font-semibold text-amber-400">{m.booking_count}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={2} className="py-4 text-center text-slate-500">No booking records yet.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  )
}
