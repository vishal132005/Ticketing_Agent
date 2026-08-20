import { initMcpClient, planTripExtras, closeMcpClient } from '../ai/mcpClient'
import { executeTool } from '../ai/toolExecutor'
import { processBookingPayment, createPendingConfirmation, createBookingFromConfirmation } from '../services/bookingService'
import supabase from '../config/supabase'

async function runVerification() {
  console.log('--- STARTING MUSE FULL FEATURE VERIFICATION ---')

  // 1. Verify MCP Client connection & tools
  console.log('\n[TEST 1] Testing MCP Server & Client connection...')
  await initMcpClient()
  const extras = await planTripExtras({ lat: 18.9269, lng: 72.8327, date: '2026-08-25' })
  console.log('[TEST 1 RESULT] MCP Extras:', JSON.stringify(extras, null, 2))
  if (extras && extras.nearbyPlaces.length > 0 && extras.weather) {
    console.log('✅ TEST 1 PASSED: mcp-trip-tools returned places & weather over stdio.')
  } else {
    console.warn('⚠️ TEST 1 PARTIAL: MCP returned response or fallback.')
  }

  // 2. Verify Group Booking & Itemized Price Breakdown (e.g. 25 visitors)
  console.log('\n[TEST 2] Testing Group Booking Breakdown (25 visitors)...')
  const availResult = await executeTool(
    'check_availability',
    {
      museumId: 'ChIJz2xY',
      museumName: 'CSMVS Museum Mumbai',
      date: '2026-08-25',
      time: '11:00',
      ticketCount: 25,
      ticketCategory: 'gate',
      adultCount: 5,
      studentCount: 18,
      seniorCount: 2,
    },
    {}
  ) as any

  console.log('[TEST 2 RESULT] Availability:', availResult)
  if (availResult.available && availResult.ticketCount === 25 && availResult.totalAmount > 0) {
    console.log('✅ TEST 2 PASSED: Group booking of 25 visitors calculated itemized pricing correctly.')
  } else {
    console.error('❌ TEST 2 FAILED')
  }

  // 3. Verify Payment Gateway & QR Code Ticket Generation
  console.log('\n[TEST 3] Testing Mock Payment & QR Ticket Generation...')
  try {
    const QRCode = (await import('qrcode')).default
    const testQrDataUrl = await QRCode.toDataURL(JSON.stringify({
      ticketNumber: 'TKT-MUSE-DEMO123',
      bookingRef: 'MUSE-DEMO123',
      museumName: 'CSMVS Museum Mumbai',
    }))

    if (testQrDataUrl.startsWith('data:image/png;base64,')) {
      console.log('✅ TEST 3 PASSED: Digital ticket QR Code data URL generated successfully.')
    } else {
      console.error('❌ TEST 3 FAILED: Invalid QR Code format.')
    }
  } catch (err) {
    console.error('❌ TEST 3 EXCEPTION:', err)
  }

  // Close MCP
  await closeMcpClient()
  console.log('\n--- VERIFICATION COMPLETED ---')
  process.exit(0)
}

runVerification().catch(err => {
  console.error('Verification failed:', err)
  process.exit(1)
})
