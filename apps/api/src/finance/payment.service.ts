import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import Stripe from 'stripe';
import { FinanceService } from './finance.service.js';

@Injectable()
export class PaymentService {
  constructor(private readonly finance: FinanceService) {}

  private stripe() {
    const key = process.env.STRIPE_TEST_SECRET_KEY;
    if (!key?.startsWith('sk_test_')) throw new ServiceUnavailableException('A Stripe test key is required');
    return new Stripe(key, { maxNetworkRetries: 0, timeout: 15000 });
  }

  async createIntent(businessId: string, invoiceId: string, amount: number) {
    const mode = process.env.PAYMENTS_MODE ?? 'mock';
    if (mode === 'mock') return 'pi_mock_' + randomUUID();
    if (mode !== 'stripe_test') throw new ServiceUnavailableException('Payments are disabled');
    const intent = await this.stripe().paymentIntents.create({
      amount, currency: 'php', metadata: { businessId, invoiceId },
    }, { idempotencyKey: 'fieldpilot-invoice-' + invoiceId });
    return intent.id;
  }

  async webhook(raw: Buffer | undefined, signature: string | undefined) {
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!secret || !raw || !signature) throw new BadRequestException('Webhook signature required');
    const mode = process.env.PAYMENTS_MODE ?? 'mock';
    if (mode !== 'mock' && mode !== 'stripe_test') throw new ServiceUnavailableException('Payments are disabled');
    let event: Stripe.Event;
    try {
      // Signature verification needs the original bytes. This SDK call is local.
      const verifier = new Stripe('sk_test_signature_verification');
      event = verifier.webhooks.constructEvent(raw, signature, secret);
    } catch { throw new BadRequestException('Invalid webhook signature'); }
    if (event.livemode) throw new BadRequestException('Live payments are disabled');
    if (event.type !== 'payment_intent.succeeded') return { ignored: true };
    const intent = event.data.object as Stripe.PaymentIntent;
    if (!intent.metadata?.businessId || !intent.metadata?.invoiceId || intent.status !== 'succeeded') {
      throw new BadRequestException('Invalid payment event');
    }
    return this.finance.applyPayment({
      businessId: intent.metadata.businessId, invoiceId: intent.metadata.invoiceId,
      eventId: event.id, intentId: intent.id, amount: intent.amount_received, currency: intent.currency,
    });
  }
}
