import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { randomUUID } from 'node:crypto';

const exec = promisify(execFile);
const container = process.env.REDIS_VERIFY_CONTAINER;
if (!container?.startsWith('fieldpilot-p7-verify-') ||
    !new URL(process.env.DATABASE_URL).pathname.startsWith('/fieldpilot_verify_p7_')) {
  throw new Error('Use the isolated Phase 7 verification database and Redis container');
}
const info = JSON.parse((await exec('docker', ['inspect', container])).stdout)[0];
if (info.Config.Labels?.['fieldpilot.phase7.verify'] !== 'true') throw new Error('Verification label required');
const port = info.NetworkSettings.Ports['6379/tcp']?.find((p) => p.HostIp === '127.0.0.1')?.HostPort;
if (!port) throw new Error('Start the loopback-only verification Redis container first');
process.env.REDIS_URL = 'redis://127.0.0.1:' + port;
process.env.JOBS_ENABLED = 'true';
process.env.NOTIFICATIONS_MODE = 'mock';
process.env.AI_PROVIDER = 'mock';
const { NestFactory } = await import('@nestjs/core');
const { AppModule } = await import('../dist/app.module.js');
const { NotificationService } = await import('../dist/notifications/notification.service.js');
const { getQueueToken } = await import('@nestjs/bullmq');
const { withTenant, notificationJobs } = await import('@fieldpilot/db');
const { eq } = await import('drizzle-orm');
const app = await NestFactory.create(AppModule, { logger: ['error', 'warn'] });
try {
  await app.listen(0, '127.0.0.1');
  const base = await app.getUrl();
  async function post(path, body, token) {
    const response = await fetch(base + path, { method: 'POST', headers: {
      'content-type': 'application/json', 'x-fieldpilot-client': 'mobile',
      ...(token ? { authorization: 'Bearer ' + token } : {}),
    }, body: JSON.stringify(body) });
    if (!response.ok) throw new Error(path + ' returned ' + response.status);
    return response.json();
  }
  const id = randomUUID();
  const owner = await post('/auth/signup', { businessName: 'Worker test', timezone: 'Asia/Manila',
    email: id + '@example.test', password: 'FieldPilotLearn9!' });
  const customer = await post('/customers', { name: 'Worker test customer' }, owner.token);
  const start = Date.now() + 3600000;
  const booking = await post('/bookings', { customerId: customer.id,
    startsAt: new Date(start).toISOString(), endsAt: new Date(start + 3600000).toISOString() }, owner.token);
  const me = await fetch(base + '/auth/me', { headers: { authorization: 'Bearer ' + owner.token } }).then((r) => r.json());
  const notifications = app.get(NotificationService);
  await notifications.reconcile(new Date(), me.business.id, false);
  const key = 'reminder-' + booking.id + '-' + booking.version;
  const queue = app.get(getQueueToken('fieldpilot-notifications'));
  await queue.add('deliver', { businessId: me.business.id, key }, { jobId: key });
  let state;
  for (let i = 0; i < 100 && state !== 'sent'; i++) {
    await new Promise((resolve) => setTimeout(resolve, 200));
    const rows = await withTenant(me.business.id, (tx) => tx.select().from(notificationJobs).where(eq(notificationJobs.key, key)));
    state = rows[0]?.state;
  }
  assert.equal(state, 'sent');
  await notifications.deliver(me.business.id, key);
  console.log('Notification worker passed using the local mock.');
} finally {
  await app.close();
}
