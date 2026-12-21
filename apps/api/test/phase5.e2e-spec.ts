import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { createServer } from 'node:net';
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { resolve } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { io, type Socket } from 'socket.io-client';
import { eq } from 'drizzle-orm';
import { bookingLocations, withTenant } from '@fieldpilot/db';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';

describe('Phase 5 live updates and tracking', () => {
  let app: INestApplication;
  let url: string;
  let ownerA: string;
  let ownerB: string;
  let tech: string;
  let businessId: string;
  let jobId: string;
  const sockets: Socket[] = [];
  const suffix = randomUUID().slice(0, 8);
  const password = 'FieldPilotLearn9!';

  async function start(port = 0) {
    const fixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = fixture.createNestApplication();
    configureApp(app);
    await app.listen(port, '127.0.0.1');
    url = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;
  }

  async function signup(label: string) {
    return (await request(app.getHttpServer()).post('/auth/signup')
      .set('X-FieldPilot-Client', 'mobile')
      .send({ businessName: label, timezone: 'Asia/Manila',
        email: `p5-${label}-${suffix}@example.test`, password }).expect(201)).body;
  }

  function connect(auth: Record<string, string> = {}, cookie?: string, reconnect = false) {
    const socket = io(url, {
      auth, forceNew: true, transports: ['websocket'], reconnection: reconnect,
      reconnectionDelay: 100, reconnectionDelayMax: 200, randomizationFactor: 0,
      extraHeaders: cookie ? { Cookie: cookie, Origin: 'http://localhost:3000' } : undefined,
    });
    sockets.push(socket);
    return socket;
  }

  function event(socket: Socket, name: string, timeout = 5000): Promise<unknown> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { socket.off(name, handler); reject(new Error(`Timed out: ${name}`)); }, timeout);
      function handler(value: unknown) { clearTimeout(timer); resolve(value); }
      socket.once(name, handler);
    });
  }

  async function connected(socket: Socket) {
    if (!socket.connected) await event(socket, 'connect');
    return socket;
  }

  function post(path: string, token: string, body: object) {
    return request(app.getHttpServer()).post(path).set('Authorization', `Bearer ${token}`).send(body);
  }

  beforeAll(async () => {
    await start();
    const a = await signup('A');
    const b = await signup('B');
    ownerA = a.token;
    ownerB = b.token;
    businessId = a.business.id;
    const staff = await post('/staff', ownerA, {
      email: `p5-tech-${suffix}@example.test`, password, role: 'technician',
    }).expect(201);
    const login = await request(app.getHttpServer()).post('/auth/login')
      .set('X-FieldPilot-Client', 'mobile')
      .send({ email: `p5-tech-${suffix}@example.test`, password }).expect(200);
    tech = login.body.token;
    const customer = await post('/customers', ownerA, { name: 'Test Customer' }).expect(201);
    const job = await post('/bookings', ownerA, {
      customerId: customer.body.id, technicianId: staff.body.userId,
      startsAt: '2028-01-04T09:00:00+08:00', endsAt: '2028-01-04T10:00:00+08:00',
    }).expect(201);
    jobId = job.body.id;
  }, 30000);

  afterAll(async () => {
    for (const socket of sockets) socket.disconnect();
    await app?.close();
  });

  it('P5-2 rejects a connection without a session', async () => {
    const socket = connect();
    const error = await event(socket, 'connect_error') as Error;
    expect(error.message).toBe('Authentication required');
    expect(socket.connected).toBe(false);
  });

  it('P5-1 and P5-3 deliver a status hint to the right business and technician only', async () => {
    const a = await connected(connect({}, `fp_session=${ownerA}`));
    const b = await connected(connect({ token: ownerB, room: `office:${businessId}` }));
    const technician = await connected(connect({ token: tech }));
    let leaked = 0;
    b.on('jobs.changed', () => leaked++);
    const officeHint = event(a, 'jobs.changed', 2000);
    const techHint = event(technician, 'jobs.changed', 2000);
    await post(`/bookings/${jobId}/status`, tech, {
      status: 'en_route', mutationId: randomUUID(), baseVersion: 1,
    }).expect(200);
    expect(await officeHint).toBeUndefined();
    expect(await techHint).toBeUndefined();
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(leaked).toBe(0);
    a.disconnect(); b.disconnect(); technician.disconnect();
  });

  it('P5-4 reconnects after an API restart and refetches the authoritative job', async () => {
    // Use a separate API process because closing a Nest app also closes its DB pool.
    const reservation = createServer();
    await new Promise<void>((done) => reservation.listen(0, '127.0.0.1', done));
    const port = (reservation.address() as AddressInfo).port;
    await new Promise<void>((done, reject) => reservation.close((err) => err ? reject(err) : done()));
    const endpoint = `http://127.0.0.1:${port}`;
    let child: ChildProcess | undefined;
    async function launch() {
      child = spawn(process.execPath, [resolve('dist/main.js')], {
        env: { ...process.env, PORT: String(port) }, stdio: 'ignore',
      });
      for (let attempt = 0; attempt < 100; attempt++) {
        if (child.exitCode !== null) throw new Error('API process exited before startup');
        try { if ((await fetch(endpoint)).ok) return; } catch { /* still starting */ }
        await new Promise((done) => setTimeout(done, 100));
      }
      throw new Error('API process did not start');
    }
    async function stop() {
      if (!child || child.exitCode !== null) return;
      const exited = once(child, 'exit');
      child.kill();
      await exited;
    }
    let socket: Socket | undefined;
    try {
      await launch();
      socket = io(endpoint, { auth: { token: ownerA }, forceNew: true, transports: ['websocket'],
        reconnectionDelay: 100, reconnectionDelayMax: 200, randomizationFactor: 0 });
      await connected(socket);
      const disconnected = event(socket, 'disconnect');
      await stop();
      await disconnected;
      const reconnected = event(socket, 'connect', 15000);
      await launch();
      await reconnected;
      const response = await fetch(`${endpoint}/bookings/${jobId}`, {
        headers: { Authorization: `Bearer ${ownerA}` },
      });
      expect(response.status).toBe(200);
      expect((await response.json() as { status: string }).status).toBe('en_route');
    } finally {
      socket?.disconnect();
      await stop();
    }
  }, 40000);

  it('P5-5 expires tracking and removes location when the job ends', async () => {
    const issued = await post(`/bookings/${jobId}/tracking`, ownerA, {}).expect(201);
    const token = issued.body.token as string;
    await post(`/bookings/${jobId}/location`, ownerB, { latitude: 14.6, longitude: 121 }).expect(403);
    await post(`/bookings/${jobId}/location`, tech, { latitude: 14.6, longitude: 121 }).expect(200);
    const live = await request(app.getHttpServer()).get(`/tracking/${token}`).expect(200);
    expect(live.body.location.latitude).toBe(14.6);
    expect(live.body).not.toHaveProperty('customerName');
    await post(`/bookings/${jobId}/status`, tech, {
      status: 'in_progress', mutationId: randomUUID(), baseVersion: 2,
    }).expect(200);
    await post(`/bookings/${jobId}/status`, tech, {
      status: 'done', mutationId: randomUUID(), baseVersion: 3,
    }).expect(200);
    const expired = await request(app.getHttpServer()).get(`/tracking/${token}`).expect(410);
    expect(expired.body).not.toHaveProperty('location');
    const locations = await withTenant(businessId, (tx) => tx.select().from(bookingLocations)
      .where(eq(bookingLocations.bookingId, jobId)));
    expect(locations).toHaveLength(0);
    await post(`/bookings/${jobId}/location`, tech, { latitude: 14.6, longitude: 121 }).expect(409);
  });
});
