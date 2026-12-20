import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RemoteBooking } from '../api';
import { createSqliteDriver } from './sqliteDriver';
import { OfflineSyncEngine } from './syncEngine';

const handles = vi.hoisted(() => [] as { close(): void }[]);

// Exercise the driver's SQL on SQLite in Node. Native Expo behavior still needs a device check.
vi.mock('expo-sqlite', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  return {
    async openDatabaseAsync(name: string) {
      const sqlite = new DatabaseSync(name);
      handles.push(sqlite);
      async function runAsync(sql: string, args: (string | number | null)[] = []) {
        return sqlite.prepare(sql).run(...args);
      }
      async function transaction(work: () => Promise<void>) {
        sqlite.exec('BEGIN');
        try { await work(); sqlite.exec('COMMIT'); }
        catch (error) { sqlite.exec('ROLLBACK'); throw error; }
      }
      const api = {
        async execAsync(sql: string) { sqlite.exec(sql); },
        runAsync,
        async getFirstAsync(sql: string, args: (string | number | null)[] = []) {
          return sqlite.prepare(sql).get(...args) ?? null;
        },
        async getAllAsync(sql: string, args: (string | number | null)[] = []) {
          return sqlite.prepare(sql).all(...args);
        },
        withTransactionAsync: transaction,
        async withExclusiveTransactionAsync(work: (tx: { runAsync: typeof runAsync }) => Promise<void>) {
          await transaction(() => work({ runAsync }));
        },
      };
      return api;
    },
  };
});

function closeHandles() {
  for (const handle of handles.splice(0)) handle.close();
}
afterEach(closeHandles);

const job: RemoteBooking = {
  id: '00000000-0000-4000-8000-000000000001',
  businessId: '00000000-0000-4000-8000-000000000002',
  customerId: '00000000-0000-4000-8000-000000000003',
  technicianId: '00000000-0000-4000-8000-000000000004',
  customerName: 'Lina Cruz', customerAddress: '12 Sampaguita St.',
  status: 'assigned', startsAt: '2027-05-01T01:00:00Z', endsAt: '2027-05-01T02:00:00Z', version: 1,
};

describe('SQLite offline persistence', () => {
  it('reopens queued changes and attachments from disk in insertion order', async () => {
    const path = join(mkdtempSync(join(tmpdir(), 'fieldpilot-sqlite-test-')), 'test.db');
    const driver = createSqliteDriver(path);
    let id = 0;
    const engine = new OfflineSyncEngine(driver, () => `mutation-${++id}`, () => 1000);
    await engine.init();
    await driver.upsertJobsFromServer([job]);
    await engine.queueStatusChange(job.id, 'en_route');
    await engine.queuePhoto(job.id, 'file:///documents/photo.jpg');
    await engine.queueSignature(job.id, { width: 300, height: 150, strokes: [[{ x: 1, y: 2 }]] });
    closeHandles();

    const reopened = createSqliteDriver(path);
    await reopened.init();
    expect(await reopened.getJob(job.id)).toMatchObject({ status: 'en_route', version: 2 });
    expect((await reopened.listPendingMutations()).map((m) => m.kind)).toEqual(['status', 'photo', 'signature']);
    expect((await reopened.listAttachmentsForJob(job.id)).map((a) => a.syncState)).toEqual(['waiting', 'waiting']);
    expect(await reopened.countPendingMutations()).toBe(3);
  });

  it('rolls back the local status if the outbox insert fails', async () => {
    const path = join(mkdtempSync(join(tmpdir(), 'fieldpilot-sqlite-test-')), 'test.db');
    const driver = createSqliteDriver(path);
    const engine = new OfflineSyncEngine(driver, () => 'duplicate-id');
    await engine.init();
    await driver.upsertJobsFromServer([job]);
    await engine.queueStatusChange(job.id, 'en_route');
    await expect(engine.queueStatusChange(job.id, 'in_progress')).rejects.toThrow();
    expect(await driver.getJob(job.id)).toMatchObject({ status: 'en_route', version: 2 });
    expect(await driver.countPendingMutations()).toBe(1);
  });

  it('preserves conflicted changes across a restart without retrying them', async () => {
    const path = join(mkdtempSync(join(tmpdir(), 'fieldpilot-sqlite-test-')), 'test.db');
    const driver = createSqliteDriver(path);
    const engine = new OfflineSyncEngine(driver, () => 'conflicted-status');
    await engine.init();
    await driver.upsertJobsFromServer([job]);
    await engine.queueStatusChange(job.id, 'en_route');
    await driver.archiveMutationsForJob(job.id);
    closeHandles();
    const reopened = createSqliteDriver(path);
    await reopened.init();
    expect(await reopened.countPendingMutations()).toBe(0);
    expect(await reopened.listConflictedMutationsForJob(job.id)).toMatchObject([
      { mutationId: 'conflicted-status', payloadJson: '{"status":"en_route"}' },
    ]);
  });
});
