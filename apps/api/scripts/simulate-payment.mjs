import Stripe from 'stripe';
import { randomUUID } from 'node:crypto';

const [businessId, invoiceId, intentId, amount] = process.argv.slice(2);
if ((process.env.PAYMENTS_MODE ?? 'mock') !== 'mock' || !process.env.STRIPE_WEBHOOK_SECRET ||
    !businessId || !invoiceId || !intentId?.startsWith('pi_mock_') || !Number.isSafeInteger(Number(amount)) ||
    Number(amount) <= 0) {
  throw new Error('Use mock mode, a local webhook secret, and business ID, invoice ID, mock intent ID and positive centavos');
}
const event = { id: 'evt_mock_' + randomUUID(), object: 'event', livemode: false,
  type: 'payment_intent.succeeded', data: { object: { id: intentId, status: 'succeeded',
    amount_received: Number(amount), currency: 'php', metadata: { businessId, invoiceId } } } };
const payload = JSON.stringify(event);
const stripe = new Stripe('sk_test_local_signature_only');
const signature = stripe.webhooks.generateTestHeaderString({ payload, secret: process.env.STRIPE_WEBHOOK_SECRET });
const response = await fetch('http://127.0.0.1:3001/webhooks/stripe', {
  method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': signature }, body: payload,
});
if (!response.ok) throw new Error('Local webhook returned HTTP ' + response.status);
console.log('Local mock payment recorded.');
