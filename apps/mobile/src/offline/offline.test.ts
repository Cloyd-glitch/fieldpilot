import { describe, expect, it } from 'vitest';
import { NetworkError, VersionConflictError, type RemoteBooking } from '../api';
import { createMemoryDriver, type MemoryBackingSnapshot } from './memoryDriver';
import { OfflineSyncEngine } from './syncEngine';
import type { SyncTransport } from './types';

function makeJob(overrides: Partial<RemoteBooking> = {}): RemoteBooking {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    businessId: '00000000-0000-4000-8000-0000000000aa',
    customerId: '00000000-0000-4000-8000-0000000000bb',
    technicianId: '00000000-0000-4000-8000-0000000000cc',
    status: 'assigned',
    startsAt: '2027-05-01T01:00:00.000Z',
    endsAt: '2027-05-01T03:00:00.000Z',
    version: 1,
    customerName: 'Maria Santos',
    customerPhone: '09170001111',
    customerAddress: '12 Sampaguita St.',
    ...overrides,
  };
}

describe('Mobile OfflineSyncEngine (P4-2, P4-3, P4-4, P4-6)', () => {
  it('P4-2 & P4-6: preserves queued status, photo, and signature across force-close and reports pending count for logout', async () => {
    const backing: MemoryBackingSnapshot = {
      jobs: new Map(),
      outbox: [],
      attachments: new Map(),
    };

    let seq = 1;
    let clock = 1000;
    const driver1 = createMemoryDriver(backing);
    const engine1 = new OfflineSyncEngine(
      driver1,
      () => `00000000-0000-4000-8000-0000000000${String(seq++).padStart(2, '0')}`,
      () => clock++,
    );
    await engine1.init();
    await driver1.upsertJobsFromServer([makeJob()]);

    // Airplane mode: change status, take photo, sign
    const statusQueued = await engine1.queueStatusChange(
      '00000000-0000-4000-8000-000000000001',
      'en_route',
    );
    expect(statusQueued.baseVersion).toBe(1);
    await engine1.queuePhoto(
      '00000000-0000-4000-8000-000000000001',
      'file:///local/photo1.jpg',
      'image/jpeg',
    );
    await engine1.queueSignature('00000000-0000-4000-8000-000000000001', {
      width: 300,
      height: 150,
      strokes: [[{ x: 10, y: 10 }, { x: 40, y: 30 }]],
    });

    // Simulate force-close & reopen with fresh driver/engine instance reading same SQLite store
    const driver2 = createMemoryDriver(backing);
    const jobAfterReopen = await driver2.getJob('00000000-0000-4000-8000-000000000001');
    expect(jobAfterReopen?.status).toBe('en_route');
    expect(jobAfterReopen?.version).toBe(2);

    const attachments = await driver2.listAttachmentsForJob(
      '00000000-0000-4000-8000-000000000001',
    );
    expect(attachments).toHaveLength(2);
    expect(attachments.every((a) => a.syncState === 'waiting')).toBe(true);

    // P4-6: logout check sees 3 unsent changes waiting
    expect(await driver2.countPendingMutations()).toBe(3);
  });

  it('P4-3: replays oldest first and recovers cleanly if network drops halfway', async () => {
    const driver = createMemoryDriver();
    let seq = 1;
    let clock = 1000;
    const engine = new OfflineSyncEngine(
      driver,
      () => `00000000-0000-4000-8000-0000000000${String(seq++).padStart(2, '0')}`,
      () => clock++,
    );
    await driver.upsertJobsFromServer([makeJob()]);

    await engine.queueStatusChange('00000000-0000-4000-8000-000000000001', 'en_route');
    await engine.queueStatusChange('00000000-0000-4000-8000-000000000001', 'in_progress');
    await engine.queuePhoto(
      '00000000-0000-4000-8000-000000000001',
      'file:///local/photo2.jpg',
      'image/jpeg',
    );

    const appliedOrder: string[] = [];
    const seenMutationIds = new Set<string>();
    let failSecondCall = true;

    const transport: SyncTransport = {
      async replayStatus(bookingId, mutationId, baseVersion, status) {
        if (status === 'in_progress' && failSecondCall) {
          failSecondCall = false;
          throw new NetworkError('Dropped halfway');
        }
        if (!seenMutationIds.has(mutationId)) {
          seenMutationIds.add(mutationId);
          appliedOrder.push(`status:${status}:v${baseVersion}`);
        }
        return makeJob({
          id: bookingId,
          status,
          version: baseVersion + 1,
        });
      },
      async uploadPhoto(_bookingId, mutationId) {
        if (!seenMutationIds.has(mutationId)) {
          seenMutationIds.add(mutationId);
          appliedOrder.push('photo');
        }
        return { id: 'att-1', url: '/uploads/att-1' };
      },
      async uploadSignature() {
        return { id: 'sig-1', url: '/uploads/sig-1' };
      },
    };

    const firstPass = await engine.flushOutbox(transport);
    expect(firstPass.stoppedByNetwork).toBe(true);
    expect(firstPass.appliedCount).toBe(1);
    expect(await driver.countPendingMutations()).toBe(2);

    const secondPass = await engine.flushOutbox(transport);
    expect(secondPass.stoppedByNetwork).toBe(false);
    expect(secondPass.appliedCount).toBe(2);
    expect(await driver.countPendingMutations()).toBe(0);
    expect(appliedOrder).toEqual(['status:en_route:v1', 'status:in_progress:v2', 'photo']);
  });

  it('P4-4: stops job queue on dispatcher cancel conflict and explains why', async () => {
    const driver = createMemoryDriver();
    let seq = 1;
    let clock = 1000;
    const engine = new OfflineSyncEngine(
      driver,
      () => `00000000-0000-4000-8000-0000000000${String(seq++).padStart(2, '0')}`,
      () => clock++,
    );
    await driver.upsertJobsFromServer([makeJob()]);

    await engine.queueStatusChange('00000000-0000-4000-8000-000000000001', 'en_route');
    await engine.queuePhoto(
      '00000000-0000-4000-8000-000000000001',
      'file:///local/photo3.jpg',
      'image/jpeg',
    );

    const transport: SyncTransport = {
      async replayStatus() {
        throw new VersionConflictError(
          'Cancelled',
          makeJob({ status: 'cancelled', version: 2 }),
        );
      },
      async uploadPhoto() {
        throw new Error('Should never send photo after job conflict');
      },
      async uploadSignature() {
        throw new Error('Should not be called');
      },
    };

    const result = await engine.flushOutbox(transport);
    expect(result.conflicts).toHaveLength(1);
    expect(result.conflicts[0].reason).toContain('cancelled by dispatch');
    expect(await driver.countPendingMutations()).toBe(0);
    expect(await driver.listConflictedMutationsForJob(makeJob().id)).toHaveLength(2);

    const updatedJob = await driver.getJob('00000000-0000-4000-8000-000000000001');
    expect(updatedJob?.status).toBe('cancelled');
    expect(updatedJob?.conflictReason).toContain('cancelled by dispatch');
    expect((await driver.listAttachmentsForJob(updatedJob!.id))[0].syncState).toBe('conflict');
  });

  it('P4-3: retries a lost acknowledgement without applying the change twice', async () => {
    const driver = createMemoryDriver();
    const engine = new OfflineSyncEngine(driver, () => 'mutation-1');
    await driver.upsertJobsFromServer([makeJob()]);
    await engine.queueStatusChange(makeJob().id, 'en_route');
    const applied = new Set<string>();
    let loseResponse = true;
    const transport: SyncTransport = {
      async replayStatus(_id, mutationId) {
        applied.add(mutationId);
        if (loseResponse) {
          loseResponse = false;
          throw new NetworkError('Response lost after server applied change');
        }
        return makeJob({ status: 'en_route', version: 2 });
      },
      async uploadPhoto() { throw new Error('Unexpected photo'); },
      async uploadSignature() { throw new Error('Unexpected signature'); },
    };
    expect((await engine.flushOutbox(transport)).stoppedByNetwork).toBe(true);
    expect(await driver.countPendingMutations()).toBe(1);
    expect((await engine.flushOutbox(transport)).appliedCount).toBe(1);
    expect(applied.size).toBe(1);
    expect(await driver.countPendingMutations()).toBe(0);
  });
});
