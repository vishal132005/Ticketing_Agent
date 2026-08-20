import apiClient from './apiClient'
import type { Booking } from '@/types'

export const bookingService = {
    async getBookings(): Promise<Booking[]> {
        const res = await apiClient.get('/bookings')
        return res.data.bookings as Booking[]
    },

    async getBookingById(bookingId: string): Promise<Booking> {
        const res = await apiClient.get(`/bookings/${bookingId}`)
        return res.data.booking as Booking
    },
}

export default bookingService
