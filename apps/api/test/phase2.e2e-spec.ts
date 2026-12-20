import { createHash, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { db, sessions, users } from '@fieldpilot/db';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';

function extractCookieHeader(setCookie: string[] | string | undefined): string {
  const list = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  return list.map((entry) => entry.split(';')[0]).join('; ');
}

describe('Phase 2 API security, auth, roles, and bookings (e2e)', () => {
  let app: INestApplication<App>;
  const suffix = randomUUID().slice(0, 8);
  const ownerAEmail = `owner-a-${suffix}@example.test`;
  const ownerBEmail = `owner-b-${suffix}@example.test`;
  const techAEmail = `tech-a-${suffix}@example.test`;
  const password = 'CorrectHorseBattery9!';

  let businessAId: string;
  let businessBId: string;
  let tokenA: string;
  let cookieA: string;
  let tokenB: string;
  let techAToken: string;
  let techAId: string;
  let customerAId: string;
  let bookingAId: string;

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
        businessName: `CoolAir A ${suffix}`,
        timezone: 'Asia/Manila',
        email: ownerAEmail,
        password,
      })
      .expect(201);

    businessAId = signupA.body.business.id;
    tokenA = signupA.body.token;
    cookieA = extractCookieHeader(signupA.headers['set-cookie']);
    expect(cookieA).toContain('fp_session=');
    expect(String(signupA.headers['set-cookie'])).toContain('HttpOnly');
    expect(String(signupA.headers['set-cookie'])).toContain('SameSite=Lax');

    const signupB = await request(app.getHttpServer())
      .post('/auth/signup')
      .set('X-FieldPilot-Client', 'mobile')
      .send({
        businessName: `CoolAir B ${suffix}`,
        timezone: 'Asia/Manila',
        email: ownerBEmail,
        password,
      })
      .expect(201);

    businessBId = signupB.body.business.id;
    tokenB = signupB.body.token;

    const staffRes = await request(app.getHttpServer())
      .post('/staff')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        email: techAEmail,
        password,
        role: 'technician',
      })
      .expect(201);
    techAId = staffRes.body.userId;

    const techLogin = await request(app.getHttpServer())
      .post('/auth/login')
      .set('X-FieldPilot-Client', 'mobile')
      .send({ email: techAEmail, password })
      .expect(200);
    techAToken = techLogin.body.token;

    const custRes = await request(app.getHttpServer())
      .post('/customers')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        name: 'Maria Santos',
        phone: '09170001111',
        address: '12 Sampaguita St.',
      })
      .expect(201);
    customerAId = custRes.body.id;

    const bookRes = await request(app.getHttpServer())
      .post('/bookings')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        customerId: customerAId,
        technicianId: techAId,
        startsAt: '2027-03-01T01:00:00+08:00',
        endsAt: '2027-03-01T02:00:00+08:00',
      })
      .expect(201);
    bookingAId = bookRes.body.id;
    expect(bookRes.body.status).toBe('assigned');
  });

  afterAll(async () => {
    await app.close();
  });

  it('P2-1: rejects /bookings and /customers with no session (401)', async () => {
    await request(app.getHttpServer()).get('/bookings').expect(401);
    await request(app.getHttpServer()).get('/customers').expect(401);
  });

  it('P2-2: rejects technician calling POST /bookings (403)', async () => {
    await request(app.getHttpServer())
      .post('/bookings')
      .set('Authorization', `Bearer ${techAToken}`)
      .send({
        customerId: customerAId,
        startsAt: '2027-03-02T01:00:00+08:00',
        endsAt: '2027-03-02T02:00:00+08:00',
      })
      .expect(403);
  });

  it('P2-3: Business B requesting Business A booking ID receives 404 with no details leaked', async () => {
    const res = await request(app.getHttpServer())
      .get(`/bookings/${bookingAId}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(404);
    expect(JSON.stringify(res.body)).not.toContain(businessAId);
    expect(JSON.stringify(res.body)).not.toContain(customerAId);
    expect(res.body.message).toBe('Booking not found');
  });

  it('P2-4: rejects end time before start time with 400 naming endsAt', async () => {
    const res = await request(app.getHttpServer())
      .post('/bookings')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        customerId: customerAId,
        startsAt: '2027-03-03T10:00:00+08:00',
        endsAt: '2027-03-03T09:00:00+08:00',
      })
      .expect(400);
    expect(JSON.stringify(res.body)).toContain('endsAt');
  });

  it('P2-5: sends two overlapping jobs at the same moment -> one 201, one 409', async () => {
    const payload = {
      customerId: customerAId,
      technicianId: techAId,
      startsAt: '2027-03-04T09:00:00+08:00',
      endsAt: '2027-03-04T11:00:00+08:00',
    };

    const [r1, r2] = await Promise.all([
      request(app.getHttpServer())
        .post('/bookings')
        .set('Authorization', `Bearer ${tokenA}`)
        .send(payload),
      request(app.getHttpServer())
        .post('/bookings')
        .set('Authorization', `Bearer ${tokenA}`)
        .send(payload),
    ]);

    const statuses = [r1.status, r2.status].sort((x, y) => x - y);
    expect(statuses).toEqual([201, 409]);
  });

  it('P2-6: ignores client-supplied businessId and saves under session business', async () => {
    const custRes = await request(app.getHttpServer())
      .post('/customers')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        name: 'Spoof Check Customer',
        businessId: businessBId,
      })
      .expect(201);
    expect(custRes.body.businessId).toBe(businessAId);

    const bookRes = await request(app.getHttpServer())
      .post('/bookings')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        businessId: businessBId,
        customerId: custRes.body.id,
        startsAt: '2027-03-05T09:00:00+08:00',
        endsAt: '2027-03-05T10:00:00+08:00',
      })
      .expect(201);
    expect(bookRes.body.businessId).toBe(businessAId);
  });

  it('enforces Origin check on state-changing cookie requests and maps 23503 -> 400', async () => {
    await request(app.getHttpServer())
      .post('/customers')
      .set('Cookie', cookieA)
      .set('Origin', 'http://evil.example')
      .send({ name: 'Blocked Origin' })
      .expect(403);

    await request(app.getHttpServer())
      .post('/customers')
      .set('Cookie', cookieA)
      .set('Origin', 'http://localhost:3000')
      .send({ name: 'Allowed Cookie Origin' })
      .expect(201);

    await request(app.getHttpServer())
      .post('/bookings')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        customerId: customerAId,
        startsAt: '2027-03-06T09:00:00+08:00',
        endsAt: '2027-03-06T10:00:00+08:00',
      })
      .expect(400);
  });

  it('enforces booking status transition rules and PATCH updates', async () => {
    const patchRes = await request(app.getHttpServer())
      .patch(`/bookings/${bookingAId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ endsAt: '2027-03-01T02:30:00+08:00' })
      .expect(200);
    expect(patchRes.body.version).toBe(2);

    await request(app.getHttpServer())
      .post(`/bookings/${bookingAId}/status`)
      .set('Authorization', `Bearer ${techAToken}`)
      .send({ status: 'done' })
      .expect(400);

    await request(app.getHttpServer())
      .post(`/bookings/${bookingAId}/status`)
      .set('Authorization', `Bearer ${techAToken}`)
      .send({ status: 'en_route' })
      .expect(200);

    await request(app.getHttpServer())
      .post(`/bookings/${bookingAId}/status`)
      .set('Authorization', `Bearer ${techAToken}`)
      .send({ status: 'cancelled' })
      .expect(403);
  });

  it('P2-8: stores argon2id password hashes and SHA-256 session token hashes in DB', async () => {
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.email, ownerAEmail))
      .limit(1);
    expect(user.passwordHash.startsWith('$argon2id$')).toBe(true);
    expect(user.passwordHash).not.toContain(password);

    const expectedHash = createHash('sha256').update(tokenA).digest('hex');
    const [sessionRow] = await db
      .select()
      .from(sessions)
      .where(eq(sessions.tokenHash, expectedHash))
      .limit(1);
    expect(sessionRow).toBeDefined();
    expect(sessionRow.tokenHash).not.toBe(tokenA);
  });

  it('P2-9: rejects token after logout or expiry with 401', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .set('X-FieldPilot-Client', 'mobile')
      .send({ email: ownerAEmail, password })
      .expect(200);
    const freshToken = loginRes.body.token as string;

    await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${freshToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .post('/auth/logout')
      .set('Authorization', `Bearer ${freshToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${freshToken}`)
      .expect(401);

    const loginForExpiry = await request(app.getHttpServer())
      .post('/auth/login')
      .set('X-FieldPilot-Client', 'mobile')
      .send({ email: ownerBEmail, password })
      .expect(200);
    const expiringToken = loginForExpiry.body.token as string;
    const expiringHash = createHash('sha256').update(expiringToken).digest('hex');

    await db
      .update(sessions)
      .set({ expiresAt: new Date(Date.now() - 60_000) })
      .where(eq(sessions.tokenHash, expiringHash));

    await request(app.getHttpServer())
      .get('/bookings')
      .set('Authorization', `Bearer ${expiringToken}`)
      .expect(401);
  });

  it('keeps web session tokens out of signup and login response bodies', async () => {
    const email = `web-${suffix}@example.test`;
    const signup = await request(app.getHttpServer())
      .post('/auth/signup')
      .send({ businessName: 'Web test', timezone: 'Asia/Manila', email, password })
      .expect(201);
    expect(signup.body).not.toHaveProperty('token');
    expect(String(signup.headers['set-cookie'])).toContain('HttpOnly');
    expect(signup.headers['cache-control']).toBe('no-store');

    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password })
      .expect(200);
    expect(login.body).not.toHaveProperty('token');
    expect(String(login.headers['set-cookie'])).toContain('HttpOnly');
    expect(login.headers['cache-control']).toBe('no-store');
  });

  it('P2-7: throttles repeated wrong-password login attempts with 429', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 7; i++) {
      const res = await request(app.getHttpServer())
        .post('/auth/login')
        .set('X-FieldPilot-Client', 'mobile')
        .send({ email: ownerAEmail, password: 'WrongPassword123!' });
      statuses.push(res.status);
    }
    expect(statuses).toContain(401);
    expect(statuses.at(-1)).toBe(429);
  });
});
