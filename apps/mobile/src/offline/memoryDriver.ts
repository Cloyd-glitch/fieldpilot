import type { RemoteBooking } from '../api';
import type {
  CachedJob,
  LocalAttachment,
  OfflineDbDriver,
  OutboxMutation,
} from './types';

export interface MemoryBackingSnapshot {
  jobs: Map<string, CachedJob>;
  outbox: OutboxMutation[];
  attachments: Map<string, LocalAttachment>;
  conflicts?: OutboxMutation[];
}

/**
 * Persistent-capable in-memory driver matching SQLite semantics for fast unit tests
 * (can be re-instantiated with the same backing snapshot to simulate force-close & reopen).
 */
export function createMemoryDriver(
  backing: MemoryBackingSnapshot = {
    jobs: new Map(),
    outbox: [],
    attachments: new Map(),
  },
): OfflineDbDriver {
  return {
    async init() {},

    async listJobs() {
      return Array.from(backing.jobs.values()).sort((a, b) =>
        a.startsAt.localeCompare(b.startsAt),
      );
    },

    async getJob(bookingId) {
      const job = backing.jobs.get(bookingId);
      return job ? { ...job } : null;
    },

    async upsertJobsFromServer(jobs: RemoteBooking[]) {
      const now = new Date().toISOString();
      for (const job of jobs) {
        const hasPending = backing.outbox.some((m) => m.bookingId === job.id);
        if (hasPending) continue;
        const existing = backing.jobs.get(job.id);
        backing.jobs.set(job.id, {
          id: job.id,
          businessId: job.businessId,
          customerId: job.customerId,
          customerName: job.customerName ?? job.customerId.slice(0, 8),
          customerPhone: job.customerPhone ?? null,
          customerAddress: job.customerAddress ?? null,
          technicianId: job.technicianId ?? null,
          status: job.status,
          startsAt: job.startsAt,
          endsAt: job.endsAt,
          version: job.version,
          conflictReason: existing?.conflictReason ?? null,
          updatedAt: now,
        });
      }
    },

    async upsertSingleJobFromServer(job, conflictReason = null) {
      const existing = backing.jobs.get(job.id);
      backing.jobs.set(job.id, {
        id: job.id,
        businessId: job.businessId,
        customerId: job.customerId,
        customerName: job.customerName ?? existing?.customerName ?? job.customerId.slice(0, 8),
        customerPhone: job.customerPhone === undefined ? existing?.customerPhone ?? null : job.customerPhone,
        customerAddress: job.customerAddress === undefined ? existing?.customerAddress ?? null : job.customerAddress,
        technicianId: job.technicianId ?? null,
        status: job.status,
        startsAt: job.startsAt,
        endsAt: job.endsAt,
        version: job.version,
        conflictReason,
        updatedAt: new Date().toISOString(),
      });
    },

    async updateLocalJob(bookingId, patch) {
      const existing = backing.jobs.get(bookingId);
      if (!existing) return;
      backing.jobs.set(bookingId, {
        ...existing,
        ...patch,
        updatedAt: new Date().toISOString(),
      });
    },

    async enqueueMutation(m) {
      backing.outbox.push({ ...m });
    },

    async queueStatusMutation(m, status) {
      const job = backing.jobs.get(m.bookingId);
      if (!job || job.version !== m.baseVersion) throw new Error('Local job version changed');
      backing.outbox.push({ ...m });
      backing.jobs.set(job.id, { ...job, status, version: job.version + 1, conflictReason: null });
    },

    async queueAttachmentMutation(m, attachment) {
      backing.attachments.set(attachment.mutationId, { ...attachment });
      backing.outbox.push({ ...m });
    },

    async listPendingMutations() {
      return [...backing.outbox].sort((a, b) => a.createdAt - b.createdAt);
    },

    async removeMutation(mutationId) {
      const idx = backing.outbox.findIndex((m) => m.mutationId === mutationId);
      if (idx !== -1) backing.outbox.splice(idx, 1);
    },

    async removeMutationsForJob(bookingId) {
      for (let i = backing.outbox.length - 1; i >= 0; i--) {
        if (backing.outbox[i].bookingId === bookingId) {
          backing.outbox.splice(i, 1);
        }
      }
    },

    async archiveMutationsForJob(bookingId) {
      backing.conflicts ??= [];
      backing.conflicts.push(...backing.outbox.filter((m) => m.bookingId === bookingId));
      for (let i = backing.outbox.length - 1; i >= 0; i--) {
        if (backing.outbox[i].bookingId === bookingId) backing.outbox.splice(i, 1);
      }
    },

    async listConflictedMutationsForJob(bookingId) {
      return (backing.conflicts ?? []).filter((m) => m.bookingId === bookingId);
    },

    async countPendingMutations() {
      return backing.outbox.length;
    },

    async countPendingForJob(bookingId) {
      return backing.outbox.filter((m) => m.bookingId === bookingId).length;
    },

    async upsertAttachment(a) {
      backing.attachments.set(a.mutationId, { ...a });
    },

    async listAttachmentsForJob(bookingId) {
      return Array.from(backing.attachments.values())
        .filter((a) => a.bookingId === bookingId)
        .sort((a, b) => a.createdAt - b.createdAt);
    },

    async markAttachmentSynced(mutationId, serverUrl) {
      const existing = backing.attachments.get(mutationId);
      if (existing) {
        backing.attachments.set(mutationId, {
          ...existing,
          syncState: 'synced',
          serverUrl,
        });
      }
    },

    async markAttachmentsConflictForJob(bookingId) {
      for (const [id, att] of backing.attachments.entries()) {
        if (att.bookingId === bookingId && att.syncState === 'waiting') {
          backing.attachments.set(id, { ...att, syncState: 'conflict' });
        }
      }
    },

    async clearAll() {
      backing.jobs.clear();
      backing.outbox.length = 0;
      backing.attachments.clear();
      backing.conflicts = [];
    },
  };
}
