import * as SQLite from 'expo-sqlite';
import type { RemoteBooking } from '../api';
import type {
  CachedJob,
  LocalAttachment,
  OfflineDbDriver,
  OutboxMutation,
} from './types';

function mapJobRow(row: Record<string, unknown>): CachedJob {
  return {
    id: String(row.id),
    businessId: String(row.business_id),
    customerId: String(row.customer_id),
    customerName: String(row.customer_name),
    customerPhone: row.customer_phone ? String(row.customer_phone) : null,
    customerAddress: row.customer_address ? String(row.customer_address) : null,
    technicianId: row.technician_id ? String(row.technician_id) : null,
    status: row.status as CachedJob['status'],
    startsAt: String(row.starts_at),
    endsAt: String(row.ends_at),
    version: Number(row.version),
    conflictReason: row.conflict_reason ? String(row.conflict_reason) : null,
    updatedAt: String(row.updated_at),
  };
}

export function createSqliteDriver(dbName = 'fieldpilot.db'): OfflineDbDriver {
  let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

  function getDb() {
    if (!dbPromise) {
      dbPromise = SQLite.openDatabaseAsync(dbName);
    }
    return dbPromise;
  }

  return {
    async init() {
      const db = await getDb();
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS cached_jobs (
          id TEXT PRIMARY KEY NOT NULL,
          business_id TEXT NOT NULL,
          customer_id TEXT NOT NULL,
          customer_name TEXT NOT NULL,
          customer_phone TEXT,
          customer_address TEXT,
          technician_id TEXT,
          status TEXT NOT NULL,
          starts_at TEXT NOT NULL,
          ends_at TEXT NOT NULL,
          version INTEGER NOT NULL,
          conflict_reason TEXT,
          updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS outbox (
          mutation_id TEXT PRIMARY KEY NOT NULL,
          booking_id TEXT NOT NULL,
          kind TEXT NOT NULL,
          base_version INTEGER,
          payload_json TEXT NOT NULL,
          created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS local_attachments (
          mutation_id TEXT PRIMARY KEY NOT NULL,
          booking_id TEXT NOT NULL,
          kind TEXT NOT NULL,
          local_uri TEXT,
          mime_type TEXT NOT NULL,
          strokes_json TEXT,
          sync_state TEXT NOT NULL,
          server_url TEXT,
          created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS conflicted_mutations (
          mutation_id TEXT PRIMARY KEY NOT NULL,
          booking_id TEXT NOT NULL,
          kind TEXT NOT NULL,
          base_version INTEGER,
          payload_json TEXT NOT NULL,
          created_at INTEGER NOT NULL
        );
      `);
    },

    async listJobs() {
      const db = await getDb();
      const rows = await db.getAllAsync<Record<string, unknown>>(
        'SELECT * FROM cached_jobs ORDER BY starts_at ASC',
      );
      return rows.map(mapJobRow);
    },

    async getJob(bookingId) {
      const db = await getDb();
      const row = await db.getFirstAsync<Record<string, unknown>>(
        'SELECT * FROM cached_jobs WHERE id = ?',
        [bookingId],
      );
      return row ? mapJobRow(row) : null;
    },

    async upsertJobsFromServer(jobs: RemoteBooking[]) {
      const db = await getDb();
      const now = new Date().toISOString();
      await db.withTransactionAsync(async () => {
        for (const job of jobs) {
          const pending = await db.getFirstAsync<{ cnt: number }>(
            'SELECT COUNT(*) AS cnt FROM outbox WHERE booking_id = ?',
            [job.id],
          );
          if ((pending?.cnt ?? 0) > 0) {
            // Preserve local queued status/version until outbox finishes or conflicts
            continue;
          }
          await db.runAsync(
            `INSERT INTO cached_jobs (
              id, business_id, customer_id, customer_name, customer_phone, customer_address,
              technician_id, status, starts_at, ends_at, version, conflict_reason, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
            ON CONFLICT(id) DO UPDATE SET
              customer_name = excluded.customer_name,
              customer_phone = excluded.customer_phone,
              customer_address = excluded.customer_address,
              technician_id = excluded.technician_id,
              status = excluded.status,
              starts_at = excluded.starts_at,
              ends_at = excluded.ends_at,
              version = excluded.version,
              updated_at = excluded.updated_at`,
            [
              job.id,
              job.businessId,
              job.customerId,
              job.customerName ?? job.customerId.slice(0, 8),
              job.customerPhone ?? null,
              job.customerAddress ?? null,
              job.technicianId ?? null,
              job.status,
              job.startsAt,
              job.endsAt,
              job.version,
              now,
            ],
          );
        }
      });
    },

    async upsertSingleJobFromServer(job: RemoteBooking, conflictReason = null) {
      const db = await getDb();
      const now = new Date().toISOString();
      const existing = await this.getJob(job.id);
      await db.runAsync(
        `INSERT INTO cached_jobs (
          id, business_id, customer_id, customer_name, customer_phone, customer_address,
          technician_id, status, starts_at, ends_at, version, conflict_reason, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          customer_name = excluded.customer_name,
          customer_phone = excluded.customer_phone,
          customer_address = excluded.customer_address,
          technician_id = excluded.technician_id,
          status = excluded.status,
          starts_at = excluded.starts_at,
          ends_at = excluded.ends_at,
          version = excluded.version,
          conflict_reason = excluded.conflict_reason,
          updated_at = excluded.updated_at`,
        [
          job.id,
          job.businessId,
          job.customerId,
          job.customerName ?? existing?.customerName ?? job.customerId.slice(0, 8),
          job.customerPhone === undefined ? existing?.customerPhone ?? null : job.customerPhone,
          job.customerAddress === undefined ? existing?.customerAddress ?? null : job.customerAddress,
          job.technicianId ?? null,
          job.status,
          job.startsAt,
          job.endsAt,
          job.version,
          conflictReason,
          now,
        ],
      );
    },

    async updateLocalJob(bookingId, patch) {
      const db = await getDb();
      const existing = await this.getJob(bookingId);
      if (!existing) return;
      await db.runAsync(
        `UPDATE cached_jobs SET status = ?, version = ?, conflict_reason = ?, updated_at = ? WHERE id = ?`,
        [
          patch.status ?? existing.status,
          patch.version ?? existing.version,
          patch.conflictReason !== undefined ? patch.conflictReason : existing.conflictReason,
          new Date().toISOString(),
          bookingId,
        ],
      );
    },

    async enqueueMutation(m) {
      const db = await getDb();
      await db.runAsync(
        `INSERT INTO outbox (mutation_id, booking_id, kind, base_version, payload_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [m.mutationId, m.bookingId, m.kind, m.baseVersion, m.payloadJson, m.createdAt],
      );
    },

    async queueStatusMutation(m, status) {
      const db = await getDb();
      await db.withExclusiveTransactionAsync(async (tx) => {
        const result = await tx.runAsync(
          'UPDATE cached_jobs SET status = ?, version = version + 1, conflict_reason = NULL, updated_at = ? WHERE id = ? AND version = ?',
          [status, new Date().toISOString(), m.bookingId, m.baseVersion],
        );
        if (result.changes !== 1) throw new Error('Local job version changed');
        await tx.runAsync(
          'INSERT INTO outbox (mutation_id, booking_id, kind, base_version, payload_json, created_at) VALUES (?, ?, ?, ?, ?, ?)',
          [m.mutationId, m.bookingId, m.kind, m.baseVersion, m.payloadJson, m.createdAt],
        );
      });
    },

    async queueAttachmentMutation(m, a) {
      const db = await getDb();
      await db.withExclusiveTransactionAsync(async (tx) => {
        await tx.runAsync(
          'INSERT INTO local_attachments (mutation_id, booking_id, kind, local_uri, mime_type, strokes_json, sync_state, server_url, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [a.mutationId, a.bookingId, a.kind, a.localUri, a.mimeType, a.strokesJson, a.syncState, a.serverUrl, a.createdAt],
        );
        await tx.runAsync(
          'INSERT INTO outbox (mutation_id, booking_id, kind, base_version, payload_json, created_at) VALUES (?, ?, ?, ?, ?, ?)',
          [m.mutationId, m.bookingId, m.kind, m.baseVersion, m.payloadJson, m.createdAt],
        );
      });
    },

    async listPendingMutations() {
      const db = await getDb();
      const rows = await db.getAllAsync<Record<string, unknown>>(
        'SELECT * FROM outbox ORDER BY created_at ASC, rowid ASC',
      );
      return rows.map((r) => ({
        mutationId: String(r.mutation_id),
        bookingId: String(r.booking_id),
        kind: r.kind as OutboxMutation['kind'],
        baseVersion: r.base_version === null ? null : Number(r.base_version),
        payloadJson: String(r.payload_json),
        createdAt: Number(r.created_at),
      }));
    },

    async removeMutation(mutationId) {
      const db = await getDb();
      await db.runAsync('DELETE FROM outbox WHERE mutation_id = ?', [mutationId]);
    },

    async removeMutationsForJob(bookingId) {
      const db = await getDb();
      await db.runAsync('DELETE FROM outbox WHERE booking_id = ?', [bookingId]);
    },

    async archiveMutationsForJob(bookingId) {
      const db = await getDb();
      await db.withExclusiveTransactionAsync(async (tx) => {
        await tx.runAsync('INSERT INTO conflicted_mutations SELECT * FROM outbox WHERE booking_id = ?', [bookingId]);
        await tx.runAsync('DELETE FROM outbox WHERE booking_id = ?', [bookingId]);
      });
    },

    async listConflictedMutationsForJob(bookingId) {
      const db = await getDb();
      const rows = await db.getAllAsync<Record<string, unknown>>(
        'SELECT * FROM conflicted_mutations WHERE booking_id = ? ORDER BY created_at ASC, rowid ASC', [bookingId],
      );
      return rows.map((r) => ({
        mutationId: String(r.mutation_id), bookingId: String(r.booking_id),
        kind: r.kind as OutboxMutation['kind'],
        baseVersion: r.base_version === null ? null : Number(r.base_version),
        payloadJson: String(r.payload_json), createdAt: Number(r.created_at),
      }));
    },

    async countPendingMutations() {
      const db = await getDb();
      const row = await db.getFirstAsync<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM outbox');
      return Number(row?.cnt ?? 0);
    },

    async countPendingForJob(bookingId) {
      const db = await getDb();
      const row = await db.getFirstAsync<{ cnt: number }>(
        'SELECT COUNT(*) AS cnt FROM outbox WHERE booking_id = ?',
        [bookingId],
      );
      return Number(row?.cnt ?? 0);
    },

    async upsertAttachment(a) {
      const db = await getDb();
      await db.runAsync(
        `INSERT OR REPLACE INTO local_attachments (
          mutation_id, booking_id, kind, local_uri, mime_type, strokes_json, sync_state, server_url, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          a.mutationId,
          a.bookingId,
          a.kind,
          a.localUri,
          a.mimeType,
          a.strokesJson,
          a.syncState,
          a.serverUrl,
          a.createdAt,
        ],
      );
    },

    async listAttachmentsForJob(bookingId) {
      const db = await getDb();
      const rows = await db.getAllAsync<Record<string, unknown>>(
        'SELECT * FROM local_attachments WHERE booking_id = ? ORDER BY created_at ASC',
        [bookingId],
      );
      return rows.map((r) => ({
        mutationId: String(r.mutation_id),
        bookingId: String(r.booking_id),
        kind: r.kind as LocalAttachment['kind'],
        localUri: r.local_uri ? String(r.local_uri) : null,
        mimeType: String(r.mime_type),
        strokesJson: r.strokes_json ? String(r.strokes_json) : null,
        syncState: r.sync_state as LocalAttachment['syncState'],
        serverUrl: r.server_url ? String(r.server_url) : null,
        createdAt: Number(r.created_at),
      }));
    },

    async markAttachmentSynced(mutationId, serverUrl) {
      const db = await getDb();
      await db.runAsync(
        `UPDATE local_attachments SET sync_state = 'synced', server_url = ? WHERE mutation_id = ?`,
        [serverUrl, mutationId],
      );
    },

    async markAttachmentsConflictForJob(bookingId) {
      const db = await getDb();
      await db.runAsync(
        `UPDATE local_attachments SET sync_state = 'conflict' WHERE booking_id = ? AND sync_state = 'waiting'`,
        [bookingId],
      );
    },

    async clearAll() {
      const db = await getDb();
      await db.execAsync('DELETE FROM outbox; DELETE FROM conflicted_mutations; DELETE FROM local_attachments; DELETE FROM cached_jobs;');
    },
  };
}
