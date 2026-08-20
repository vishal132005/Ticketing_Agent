import { initiateBookingPayment } from './src/services/paymentService';
import { env } from './src/config/env';

async function testEndpoint() {
    try {
        // Use the recent booking ID
        const bookingId = '933f5ba5-6706-4c52-a103-27e29efb8864';
        const userId = 'b345ad76-a817-4331-b157-108cbd337c96';
        
        console.log(`Initiating payment for booking ${bookingId} and user ${userId}`);
        const result = await initiateBookingPayment(bookingId, userId);
        console.log('Result:', result);
    } catch (err: any) {
        console.error('Error:', err);
    }
}

testEndpoint();
