import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { businesses, db, plans, withTenant, notificationJobs } from '@fieldpilot/db';
import { eq } from 'drizzle-orm';
import Stripe from 'stripe';
import request from 'supertest';
import { vi } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { NotificationDelivery } from '../src/notifications/notification-delivery.service.js';
import { NotificationService } from '../src/notifications/notification.service.js';

describe('Phase 7 money and reminders', () => {
  let app: INestApplication;
  const secret = 'whsec_fieldpilot_local_test_only';
  const oldSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const oldMode = process.env.PAYMENTS_MODE;
  const oldProvider = process.env.AI_PROVIDER;
  const oldJobs = process.env.JOBS_ENABLED;
  const stripe = new Stripe('sk_test_local_signature_only');
  const suffix = randomUUID().slice(0, 8);
  const auth = (token: string) => ({ Authorization: 'Bearer ' + token });
  const post = (path: string, token: string, body: object = {}) =>
    request(app.getHttpServer()).post(path).set(auth(token)).send(body);

  async function signup(name: string) {
    const response = await request(app.getHttpServer()).post('/auth/signup').set('X-FieldPilot-Client', 'mobile')
      .send({ businessName: name, timezone: 'Asia/Manila', email: name + suffix + '@example.test', password: 'FieldPilotLearn9!' })
      .expect(201);
    const token = response.body.token as string;
    const me = await request(app.getHttpServer()).get('/auth/me').set(auth(token)).expect(200);
    return { token, businessId: me.body.business.id as string };
  }
  async function customer(token: string) {
    const response = await post('/customers', token, { name: '=Test Customer' }).expect(201);
    return response.body.id as string;
  }
  function webhook(event: object, signature?: string) {
    const payload = JSON.stringify(event);
    const signed = signature ?? stripe.webhooks.generateTestHeaderString({ payload, secret });
    return request(app.getHttpServer()).post('/webhooks/stripe').set('Content-Type', 'application/json')
      .set('Stripe-Signature', signed).send(payload);
  }

  beforeAll(async () => {
    process.env.STRIPE_WEBHOOK_SECRET = secret;
    process.env.PAYMENTS_MODE = 'mock';
    process.env.AI_PROVIDER = 'mock';
    const fixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = fixture.createNestApplication({ rawBody: true });
    configureApp(app);
    await app.init();
  }, 30000);
  afterAll(async () => {
    for (const [key, value] of Object.entries({ STRIPE_WEBHOOK_SECRET: oldSecret, PAYMENTS_MODE: oldMode,
      AI_PROVIDER: oldProvider, JOBS_ENABLED: oldJobs })) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
    await app?.close();
  });

  it('P7-1 and P7-2: verifies raw signatures and amounts, and records a repeated payment once', async () => {
    const owner = await signup('payment');
    const other = await signup('other');
    const customerId = await customer(owner.token);
    const doc = await post('/finance', owner.token, { kind: 'invoice', customerId, discountBps: 1000,
      lines: [{ description: 'Cleaning', quantity: 2, unitCentavos: 12500 }] }).expect(201);
    const id = doc.body.id as string;
    expect(doc.body.totalCentavos).toBe(22500);
    await request(app.getHttpServer()).patch('/finance/' + id).set(auth(owner.token)).send({ status: 'sent' }).expect(200);
    const intent = await post('/finance/' + id + '/test-payment', owner.token).expect(200);
    const event = { id: 'evt_' + randomUUID(), object: 'event', type: 'payment_intent.succeeded', livemode: false,
      data: { object: { id: intent.body.paymentIntentId, status: 'succeeded', amount_received: 22500,
        currency: 'php', metadata: { businessId: owner.businessId, invoiceId: id } } } };
    await webhook(event, 'invalid').expect(400);
    await webhook({ ...event, data: { object: { ...event.data.object, amount_received: 1 } } }).expect(400);
    await webhook({ ...event, data: { object: { ...event.data.object, currency: 'usd' } } }).expect(400);
    const before = await request(app.getHttpServer()).get('/finance').set(auth(owner.token)).expect(200);
    expect(before.body[0].status).toBe('sent');
    const results = await Promise.all([webhook(event).expect(200), webhook(event).expect(200)]);
    expect(results.map((result) => result.body.duplicate).sort()).toEqual([false, true]);
    const records = await request(app.getHttpServer()).get('/finance').set(auth(owner.token)).expect(200);
    expect(records.body[0].status).toBe('paid');
    expect((await request(app.getHttpServer()).get('/finance').set(auth(other.token)).expect(200)).body).toEqual([]);
    const csv = await request(app.getHttpServer()).get('/exports/accounting.csv').set(auth(owner.token)).expect(200);
    expect(csv.text).toContain("'=Test Customer");
  });

  it('P7-3: rescheduling and cancelling invalidate old reminders', async () => {
    const owner = await signup('reminders');
    const customerId = await customer(owner.token);
    const booking = await post('/bookings', owner.token, { customerId,
      startsAt: '2029-01-05T00:00:00Z', endsAt: '2029-01-05T01:00:00Z' }).expect(201);
    const id = booking.body.id as string;
    const delivery = new NotificationDelivery();
    const send = vi.spyOn(delivery, 'send');
    const jobs = new NotificationService(delivery);
    await jobs.reconcile(new Date('2029-01-04T08:00:00Z'), owner.businessId);
    await request(app.getHttpServer()).patch('/bookings/' + id).set(auth(owner.token))
      .send({ startsAt: '2029-01-06T00:00:00Z', endsAt: '2029-01-06T01:00:00Z' }).expect(200);
    await jobs.deliver(owner.businessId, 'reminder-' + id + '-1', new Date('2029-01-04T08:00:00Z'));
    await jobs.reconcile(new Date('2029-01-05T08:00:00Z'), owner.businessId);
    await post('/bookings/' + id + '/status', owner.token, { status: 'cancelled' }).expect(200);
    await jobs.deliver(owner.businessId, 'reminder-' + id + '-2', new Date('2029-01-05T08:00:00Z'));
    expect(send).not.toHaveBeenCalled();
    const rows = await withTenant(owner.businessId, (tx) => tx.select().from(notificationJobs));
    expect(rows.map((row) => row.state).sort()).toEqual(['skipped', 'skipped']);
  });

  it('P7-6: technician and AI limits are enforced by the server', async () => {
    const owner = await signup('limits');
    const planId = 'test-' + suffix;
    await db.insert(plans).values({ id: planId, technicianLimit: 1, monthlyAiLimit: 1 });
    await db.update(businesses).set({ planId }).where(eq(businesses.id, owner.businessId));
    await post('/staff', owner.token, { email: 'tech1-' + suffix + '@example.test', password: 'FieldPilotLearn9!', role: 'technician' }).expect(201);
    const rejected = await post('/staff', owner.token, { email: 'tech2-' + suffix + '@example.test', password: 'FieldPilotLearn9!', role: 'technician' }).expect(409);
    expect(rejected.body.message).toContain('Technician limit');
    await post('/ai/extract', owner.token, { message: 'Book cleaning' }).expect(201);
    await post('/ai/extract', owner.token, { message: 'Book cleaning' }).expect(429);
  });
});
