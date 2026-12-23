import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { createHmac, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { apiKeys, webhookDeliveries, withTenant } from '@fieldpilot/db';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { OutgoingWebhooks } from '../src/public-api/outgoing-webhooks.js';

describe('P8-1 public API keys', () => {
  let app: INestApplication;
  const auth = (token: string) => ({ Authorization: 'Bearer ' + token });
  async function signup() {
    const result = await request(app.getHttpServer()).post('/auth/signup').set('X-FieldPilot-Client', 'mobile')
      .send({ businessName: 'API test', timezone: 'Asia/Manila', email: randomUUID() + '@example.test',
        password: 'FieldPilotLearn9!' }).expect(201);
    return { token: result.body.token as string, businessId: result.body.business.id as string };
  }
  beforeAll(async () => {
    const fixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = fixture.createNestApplication();
    configureApp(app);
    await app.listen(0, '127.0.0.1');
  }, 30000);
  afterAll(async () => { await app?.close(); });

  it('rejects cross-business access and revoked keys, and enforces rate limits', async () => {
    const a = await signup();
    const b = await signup();
    const created = await request(app.getHttpServer()).post('/api-keys').set(auth(a.token))
      .send({ name: 'Local SDK' }).expect(201);
    const key = created.body.key as string;
    const id = created.body.id as string;
    const list = await request(app.getHttpServer()).get('/api-keys').set(auth(a.token)).expect(200);
    expect(JSON.stringify(list.body)).not.toContain(key);
    await request(app.getHttpServer()).get('/v1/bookings').set(auth(key)).expect(200);
    const cli = await promisify(execFile)(process.execPath, [resolve('../../packages/cli/dist/cli.js'), 'list'], {
      cwd: tmpdir(), env: { ...process.env, FIELDPILOT_API_KEY: key, FIELDPILOT_URL: await app.getUrl() },
    });
    expect(JSON.parse(cli.stdout)).toEqual([]);
    const ownCustomer = await request(app.getHttpServer()).post('/customers').set(auth(a.token))
      .send({ name: 'SDK customer' }).expect(201);
    const dir = await mkdtemp(join(tmpdir(), 'fieldpilot-cli-'));
    try {
      const file = join(dir, 'booking.json');
      await writeFile(file, JSON.stringify({ customerId: ownCustomer.body.id,
        startsAt: '2029-01-04T01:00:00Z', endsAt: '2029-01-04T02:00:00Z' }));
      const result = await promisify(execFile)(process.execPath, [resolve('../../packages/cli/dist/cli.js'), 'create', file], {
        cwd: dir, env: { ...process.env, FIELDPILOT_API_KEY: key, FIELDPILOT_URL: await app.getUrl() },
      });
      expect(JSON.parse(result.stdout).customerId).toBe(ownCustomer.body.id);
    } finally { await rm(dir, { recursive: true, force: true }); }
    await request(app.getHttpServer()).post('/api-keys/' + id + '/revoke').set(auth(b.token)).expect(404);
    const other = await request(app.getHttpServer()).post('/customers').set(auth(b.token))
      .send({ name: 'Other customer' }).expect(201);
    await request(app.getHttpServer()).post('/v1/bookings').set(auth(key)).send({
      customerId: other.body.id, startsAt: '2029-01-05T01:00:00Z', endsAt: '2029-01-05T02:00:00Z',
    }).expect(400);
    await withTenant(a.businessId, (tx) => tx.update(apiKeys)
      .set({ requestCount: 60, windowStart: Math.floor(Date.now() / 60000) }).where(eq(apiKeys.id, id)));
    await request(app.getHttpServer()).get('/v1/bookings').set(auth(key)).expect(429);
    await request(app.getHttpServer()).post('/api-keys/' + id + '/revoke').set(auth(a.token)).expect(201);
    await request(app.getHttpServer()).get('/v1/bookings').set(auth(key)).expect(401);
  });

  it('P8-2 delivers signed bytes and retries with the same event ID', async () => {
    const previousKey = process.env.WEBHOOK_ENCRYPTION_KEY;
    const previousLoopback = process.env.WEBHOOK_ALLOW_LOOPBACK;
    process.env.WEBHOOK_ENCRYPTION_KEY = randomBytes(32).toString('base64');
    process.env.WEBHOOK_ALLOW_LOOPBACK = 'true';
    const received: { body: string; signature: string }[] = [];
    const server = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (chunk: Buffer) => chunks.push(chunk));
      req.on('end', () => {
        received.push({ body: Buffer.concat(chunks).toString(), signature: String(req.headers['fieldpilot-signature']) });
        res.writeHead(received.length === 1 ? 503 : 200).end();
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('Missing test port');
      const owner = await signup();
      const configured = await request(app.getHttpServer()).put('/api-keys/webhook').set(auth(owner.token))
        .send({ url: 'http://localhost:' + address.port + '/hook' }).expect(200);
      const customer = await request(app.getHttpServer()).post('/customers').set(auth(owner.token))
        .send({ name: 'Webhook test' }).expect(201);
      await request(app.getHttpServer()).post('/bookings').set(auth(owner.token)).send({
        customerId: customer.body.id, startsAt: '2029-01-05T01:00:00Z', endsAt: '2029-01-05T02:00:00Z',
      }).expect(201);
      const worker = app.get(OutgoingWebhooks);
      await worker.tick();
      await withTenant(owner.businessId, (tx) => tx.update(webhookDeliveries).set({ nextAttempt: new Date(0) }));
      await worker.tick();
      expect(received).toHaveLength(2);
      expect(received[0].body).toBe(received[1].body);
      const match = /^t=(\d+),v1=([a-f0-9]+)$/.exec(received[0].signature)!;
      expect(createHmac('sha256', configured.body.secret).update(match[1] + '.').update(received[0].body).digest('hex')).toBe(match[2]);
      const [row] = await withTenant(owner.businessId, (tx) => tx.select().from(webhookDeliveries));
      expect(row.state).toBe('sent');
      expect(row.attempts).toBe(2);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      if (previousKey === undefined) delete process.env.WEBHOOK_ENCRYPTION_KEY; else process.env.WEBHOOK_ENCRYPTION_KEY = previousKey;
      if (previousLoopback === undefined) delete process.env.WEBHOOK_ALLOW_LOOPBACK; else process.env.WEBHOOK_ALLOW_LOOPBACK = previousLoopback;
    }
  });
});
