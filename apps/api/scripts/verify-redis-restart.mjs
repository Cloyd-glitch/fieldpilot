import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import { Queue, QueueEvents, Worker } from 'bullmq';

const exec = promisify(execFile);
const container = process.env.REDIS_VERIFY_CONTAINER;
if (!container?.startsWith('fieldpilot-p7-verify-')) throw new Error('Use a dedicated Phase 7 verification container');
const inspect = JSON.parse((await exec('docker', ['inspect', container])).stdout)[0];
if (inspect.Config.Labels?.['fieldpilot.phase7.verify'] !== 'true') throw new Error('Verification label required');
const port = inspect.NetworkSettings.Ports['6379/tcp']?.find((entry) => entry.HostIp === '127.0.0.1')?.HostPort;
if (!port) throw new Error('A loopback-only Redis port is required');
const connection = { host: '127.0.0.1', port: Number(port), maxRetriesPerRequest: null };
const name = 'fieldpilot-p7-verify-' + randomUUID();
let queue = new Queue(name, { connection });
await queue.add('deliver', { value: 1 }, { jobId: 'reminder-test-1', delay: 8000 });
await queue.close();
await exec('docker', ['restart', container]);
// Docker may assign a new loopback port after a restart.
const restarted = JSON.parse((await exec('docker', ['inspect', container])).stdout)[0];
const newPort = restarted.NetworkSettings.Ports['6379/tcp']?.find((entry) => entry.HostIp === '127.0.0.1')?.HostPort;
if (!newPort) throw new Error('Loopback Redis port unavailable after restart');
connection.port = Number(newPort);
queue = new Queue(name, { connection });
const events = new QueueEvents(name, { connection });
await events.waitUntilReady();
let deliveries = 0;
const worker = new Worker(name, async () => { deliveries++; return 'delivered'; }, { connection });
try {
  const job = await queue.getJob('reminder-test-1');
  assert(job, 'Delayed job must survive the Redis restart');
  assert.equal(await job.waitUntilFinished(events, 30000), 'delivered');
  await queue.add('deliver', { value: 1 }, { jobId: 'reminder-test-1' });
  await new Promise((resolve) => setTimeout(resolve, 1000));
  assert.equal(deliveries, 1);
  console.log('P7-4 passed. The delayed job survived restart and ran once.');
} finally {
  await worker.close();
  await events.close();
  await queue.close();
}
