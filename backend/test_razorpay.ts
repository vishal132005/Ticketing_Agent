import { createRazorpayOrder } from './src/payments/razorpayService';
import { env } from './src/config/env';

async function test() {
    try {
        const order = await createRazorpayOrder({
            amountInPaise: 10000,
            currency: 'INR',
            receipt: 'MUSE-12345678',
            notes: {
                booking_id: 'a8d56c4d-6113-4c3e-8e54-5a2a22f48bf5',
                booking_reference: 'MUSE-12345678',
                user_id: 'b6f2549d-c782-411a-82dc-215c329df028',
            }
        });
        console.log('Order created successfully:', order.id);
    } catch (err: any) {
        console.error('Razorpay Error:');
        if (err && typeof err === 'object') {
            console.error(JSON.stringify({
                status: err.statusCode,
                code: err.error?.code,
                description: err.error?.description,
                reason: err.error?.reason,
            }, null, 2));
        } else {
            console.error(err);
        }
    }
}

test();
