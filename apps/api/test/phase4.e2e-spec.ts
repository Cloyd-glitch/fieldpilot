import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';

// Minimal valid 1x1 PNG bytes
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

describe('Phase 4 API offline replay, photos, signatures, and tech isolation (e2e)', () => {
  let app: INestApplication<App>;
  const suffix = randomUUID().slice(0, 8);
  const password = 'FieldPilotLearn9!';

  let ownerAToken: string;
  let ownerBToken: string;
  let techAToken: string;
  let techBToken: string;
  let techAId: string;
  let techBId: string;
  let customerAId: string;
  let bookingForAId: string;
  let bookingForBId: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication({ rawBody: true });
    configureApp(app);
    await app.init();

    const signupA = await request(app.getHttpServer())
      .post('/auth/signup')
      .set('X-FieldPilot-Client', 'mobile')
      .send({
        businessName: `CoolAir P4 A ${suffix}`,
        timezone: 'Asia/Manila',
        email: `p4-owner-a-${suffix}@example.test`,
        password,
      })
      .expect(201);
    ownerAToken = signupA.body.token;

    const signupB = await request(app.getHttpServer())
      .post('/auth/signup')
      .set('X-FieldPilot-Client', 'mobile')
      .send({
        businessName: `CoolAir P4 B ${suffix}`,
        timezone: 'Asia/Manila',
        email: `p4-owner-b-${suffix}@example.test`,
        password,
      })
      .expect(201);
    ownerBToken = signupB.body.token;

    const staffA = await request(app.getHttpServer())
      .post('/staff')
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({ email: `p4-tech-a-${suffix}@example.test`, password, role: 'technician' })
      .expect(201);
    techAId = staffA.body.userId;

    const staffB = await request(app.getHttpServer())
      .post('/staff')
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({ email: `p4-tech-b-${suffix}@example.test`, password, role: 'technician' })
      .expect(201);
    techBId = staffB.body.userId;

    techAToken = (
      await request(app.getHttpServer())
        .post('/auth/login')
        .set('X-FieldPilot-Client', 'mobile')
        .send({ email: `p4-tech-a-${suffix}@example.test`, password })
        .expect(200)
    ).body.token;

    techBToken = (
      await request(app.getHttpServer())
        .post('/auth/login')
        .set('X-FieldPilot-Client', 'mobile')
        .send({ email: `p4-tech-b-${suffix}@example.test`, password })
        .expect(200)
    ).body.token;

    customerAId = (
      await request(app.getHttpServer())
        .post('/customers')
        .set('Authorization', `Bearer ${ownerAToken}`)
        .send({ name: 'Elena Cruz', phone: '09175551234', address: '99 Narra St.' })
        .expect(201)
    ).body.id;

    bookingForAId = (
      await request(app.getHttpServer())
        .post('/bookings')
        .set('Authorization', `Bearer ${ownerAToken}`)
        .send({
          customerId: customerAId,
          technicianId: techAId,
          startsAt: '2027-05-01T09:00:00+08:00',
          endsAt: '2027-05-01T11:00:00+08:00',
        })
        .expect(201)
    ).body.id;

    bookingForBId = (
      await request(app.getHttpServer())
        .post('/bookings')
        .set('Authorization', `Bearer ${ownerAToken}`)
        .send({
          customerId: customerAId,
          technicianId: techBId,
          startsAt: '2027-05-02T09:00:00+08:00',
          endsAt: '2027-05-02T11:00:00+08:00',
        })
        .expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('P4-5: Technician A opening Technician B job by ID returns 404', async () => {
    await request(app.getHttpServer())
      .get(`/bookings/${bookingForBId}`)
      .set('Authorization', `Bearer ${techAToken}`)
      .expect(404);

    // Technician B can read their own job with customer contact details
    const own = await request(app.getHttpServer())
      .get(`/bookings/${bookingForBId}`)
      .set('Authorization', `Bearer ${techBToken}`)
      .expect(200);
    expect(own.body.customerName).toBe('Elena Cruz');
    expect(own.body.customerAddress).toBe('99 Narra St.');
  });

  it('P4-3: offline status, photo, and signature mutations replay idempotently', async () => {
    const statusMutId = randomUUID();
    const firstStatus = await request(app.getHttpServer())
      .post(`/bookings/${bookingForAId}/status`)
      .set('Authorization', `Bearer ${techAToken}`)
      .send({ status: 'en_route', mutationId: statusMutId, baseVersion: 1 })
      .expect(200);
    expect(firstStatus.body.status).toBe('en_route');
    expect(firstStatus.body.version).toBe(2);
    expect(firstStatus.body.idempotentReplay).toBe(false);

    // Replay the exact same mutationId after dropped connection
    const replayStatus = await request(app.getHttpServer())
      .post(`/bookings/${bookingForAId}/status`)
      .set('Authorization', `Bearer ${techAToken}`)
      .send({ status: 'en_route', mutationId: statusMutId, baseVersion: 1 })
      .expect(200);
    expect(replayStatus.body.version).toBe(2);
    expect(replayStatus.body.idempotentReplay).toBe(true);

    // Upload real PNG photo with mutationId and replay it
    const photoMutId = randomUUID();
    const photo1 = await request(app.getHttpServer())
      .post(`/bookings/${bookingForAId}/photos`)
      .set('Authorization', `Bearer ${techAToken}`)
      .field('mutationId', photoMutId)
      .attach('file', TINY_PNG, { filename: 'unit.png', contentType: 'image/png' })
      .expect(200);
    expect(photo1.body.idempotentReplay).toBe(false);

    const photoReplay = await request(app.getHttpServer())
      .post(`/bookings/${bookingForAId}/photos`)
      .set('Authorization', `Bearer ${techAToken}`)
      .field('mutationId', photoMutId)
      .attach('file', TINY_PNG, { filename: 'unit.png', contentType: 'image/png' })
      .expect(200);
    expect(photoReplay.body.id).toBe(photo1.body.id);
    expect(photoReplay.body.idempotentReplay).toBe(true);

    // A mutation ID cannot be reused for a different job or attachment type.
    await request(app.getHttpServer())
      .post(`/bookings/${bookingForBId}/photos`)
      .set('Authorization', `Bearer ${techBToken}`)
      .field('mutationId', photoMutId)
      .attach('file', TINY_PNG, { filename: 'unit.png', contentType: 'image/png' })
      .expect(409);
    await request(app.getHttpServer())
      .post(`/bookings/${bookingForAId}/signatures`)
      .set('Authorization', `Bearer ${techAToken}`)
      .send({ mutationId: photoMutId, width: 300, height: 150, strokes: [[{ x: 1, y: 2 }]] })
      .expect(409);

    // Reject fake non-image file pretending to be PNG
    await request(app.getHttpServer())
      .post(`/bookings/${bookingForAId}/photos`)
      .set('Authorization', `Bearer ${techAToken}`)
      .field('mutationId', randomUUID())
      .attach('file', Buffer.from('not-an-image'), {
        filename: 'evil.png',
        contentType: 'image/png',
      })
      .expect(400);

    // Serve uploaded photo only to same business
    await request(app.getHttpServer())
      .get(photo1.body.url)
      .expect(401);
    await request(app.getHttpServer())
      .get(photo1.body.url)
      .set('Authorization', `Bearer ${ownerBToken}`)
      .expect(404);
    const served = await request(app.getHttpServer())
      .get(photo1.body.url)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .expect(200);
    expect(served.headers['content-type']).toContain('image/png');
    expect(served.headers['x-content-type-options']).toBe('nosniff');

    // Upload signature with mutationId and replay
    const sigMutId = randomUUID();
    const sig1 = await request(app.getHttpServer())
      .post(`/bookings/${bookingForAId}/signatures`)
      .set('Authorization', `Bearer ${techAToken}`)
      .send({
        mutationId: sigMutId,
        width: 300,
        height: 150,
        strokes: [
          [
            { x: 10, y: 20 },
            { x: 80, y: 60 },
          ],
        ],
      })
      .expect(200);
    expect(sig1.body.idempotentReplay).toBe(false);

    const sigReplay = await request(app.getHttpServer())
      .post(`/bookings/${bookingForAId}/signatures`)
      .set('Authorization', `Bearer ${techAToken}`)
      .send({
        mutationId: sigMutId,
        width: 300,
        height: 150,
        strokes: [
          [
            { x: 10, y: 20 },
            { x: 80, y: 60 },
          ],
        ],
      })
      .expect(200);
    expect(sigReplay.body.id).toBe(sig1.body.id);
    expect(sigReplay.body.idempotentReplay).toBe(true);
  });

  it('P4-4: returns 409 VersionConflict with current cancelled status when dispatch cancels', async () => {
    await request(app.getHttpServer())
      .post(`/bookings/${bookingForBId}/status`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({ status: 'cancelled' })
      .expect(200);

    const conflict = await request(app.getHttpServer())
      .post(`/bookings/${bookingForBId}/status`)
      .set('Authorization', `Bearer ${techBToken}`)
      .send({ status: 'en_route', mutationId: randomUUID(), baseVersion: 1 })
      .expect(409);

    expect(conflict.body.error).toBe('VersionConflict');
    expect(conflict.body.current.status).toBe('cancelled');
    expect(conflict.body.current.version).toBe(2);
  });
});
