import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import { Queue, QueueEvents, Worker } from 'bullmq';
import { bookings, businesses, customers, db, notificationJobs, pool, withTenant } from '@fieldpilot/db';
import { eq } from 'drizzle-orm';
import { NotificationService } from '../dist/notifications/notification.service.js';

const exec = promisify(execFile);
const container = process.env.REDIS_VERIFY_CONTAINER;
if (!container?.startsWith('fieldpilot-p7-verify-') ||
    !new URL(process.env.DATABASE_URL).pathname.startsWith('/fieldpilot_verify_p7_')) {
  throw new Error('Use the isolated Phase 7 verification database and Redis container');
}
async function connection() {
  const info = JSON.parse((await exec('docker', ['inspect', container])).stdout)[0];
  if (info.Config.Labels?.['fieldpilot.phase7.verify'] !== 'true') throw new Error('Verification label required');
  const port = info.NetworkSettings.Ports['6379/tcp']?.find((p) => p.HostIp === '127.0.0.1')?.HostPort;
  if (!port) throw new Error('A loopback-only Redis port is required');
  return { host: '127.0.0.1', port: Number(port), maxRetriesPerRequest: null };
}
const name = 'fieldpilot-p7-verify-' + randomUUID();
let queue = new Queue(name, { connection: await connection() });
let worker;
let events;
let deliveries = 0;
const notifications = new NotificationService({ send: async () => { deliveries++; } });
try {
  const [business] = await db.insert(businesses).values({ name: 'Reminder restart verification' }).returning();
  const { booking, dueAt } = await withTenant(business.id, async (tx) => {
    const [customer] = await tx.insert(customers).values({ businessId: business.id, name: 'Test customer' }).returning();
    const startsAt = new Date(Date.now() + 86400000 + 8000);
    const [booking] = await tx.insert(bookings).values({ businessId: business.id, customerId: customer.id,
      status: 'booked', startsAt, endsAt: new Date(startsAt.getTime() + 3600000) }).returning();
    return { booking, dueAt: new Date(startsAt.getTime() - 86400000) };
  });
  await notifications.reconcile(new Date(), business.id, false);
  const key = 'reminder-' + booking.id + '-' + booking.version;
  await queue.add('deliver', { businessId: business.id, key }, {
    jobId: key, delay: Math.max(0, dueAt.getTime() - Date.now()) + 100,
  });
  await queue.close();
  await exec('docker', ['restart', container]);
  const after = await connection();
  queue = new Queue(name, { connection: after });
  events = new QueueEvents(name, { connection: after });
  await events.waitUntilReady();
  worker = new Worker(name, async (job) => notifications.deliver(job.data.businessId, job.data.key), { connection: after });
  const job = await queue.getJob(key);
  assert(job, 'Reminder must survive restart');
  await job.waitUntilFinished(events, 30000);
  await queue.add('deliver', { businessId: business.id, key }, { jobId: key });
  await notifications.deliver(business.id, key);
  const [record] = await withTenant(business.id, (tx) => tx.select().from(notificationJobs).where(eq(notificationJobs.key, key)));
  assert.equal(record.state, 'sent');
  assert.equal(deliveries, 1);
  console.log('P7-4 passed. The persisted reminder was delivered once using mock delivery.');
} finally {
  if (worker) await worker.close();
  if (events) await events.close();
  await queue.close();
  await pool.end();
}
