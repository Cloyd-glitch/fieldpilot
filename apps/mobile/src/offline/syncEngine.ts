import type { UploadSignatureInput } from '@fieldpilot/shared';
import { t } from '@fieldpilot/shared/i18n';
import { NetworkError, VersionConflictError } from '../api';
import type { OfflineDbDriver, SyncTransport } from './types';

export interface FlushResult {
  appliedCount: number;
  stoppedByNetwork: boolean;
  conflicts: { bookingId: string; reason: string }[];
}

export class OfflineSyncEngine {
  constructor(
    private readonly driver: OfflineDbDriver,
    private readonly generateId: () => string,
    private readonly nowMs: () => number = () => Date.now(),
  ) {}

  async init() {
    await this.driver.init();
  }

  /**
   * Queues a technician status step, captures current local version as baseVersion,
   * and increments local version by 1 per Phase 4 design rules.
   */
  async queueStatusChange(
    bookingId: string,
    status: 'en_route' | 'in_progress' | 'done',
  ) {
    const job = await this.driver.getJob(bookingId);
    if (!job) {
      throw new Error('Job not found in local cache');
    }
    const mutationId = this.generateId();
    const baseVersion = job.version;
    const createdAt = this.nowMs();

    await this.driver.enqueueMutation({
      mutationId,
      bookingId,
      kind: 'status',
      baseVersion,
      payloadJson: JSON.stringify({ status }),
      createdAt,
    });

    await this.driver.updateLocalJob(bookingId, {
      status,
      version: baseVersion + 1,
      conflictReason: null,
    });

    return { mutationId, baseVersion };
  }

  async queuePhoto(bookingId: string, localUri: string, mimeType = 'image/jpeg') {
    const mutationId = this.generateId();
    const createdAt = this.nowMs();

    await this.driver.upsertAttachment({
      mutationId,
      bookingId,
      kind: 'photo',
      localUri,
      mimeType,
      strokesJson: null,
      syncState: 'waiting',
      serverUrl: null,
      createdAt,
    });

    await this.driver.enqueueMutation({
      mutationId,
      bookingId,
      kind: 'photo',
      baseVersion: null,
      payloadJson: JSON.stringify({ localUri, mimeType }),
      createdAt,
    });

    return mutationId;
  }

  async queueSignature(
    bookingId: string,
    payload: Omit<UploadSignatureInput, 'mutationId'>,
  ) {
    const mutationId = this.generateId();
    const createdAt = this.nowMs();
    const fullPayload: UploadSignatureInput = { ...payload, mutationId };

    await this.driver.upsertAttachment({
      mutationId,
      bookingId,
      kind: 'signature',
      localUri: null,
      mimeType: 'application/json',
      strokesJson: JSON.stringify(fullPayload),
      syncState: 'waiting',
      serverUrl: null,
      createdAt,
    });

    await this.driver.enqueueMutation({
      mutationId,
      bookingId,
      kind: 'signature',
      baseVersion: null,
      payloadJson: JSON.stringify(fullPayload),
      createdAt,
    });

    return mutationId;
  }

  /**
   * Sends queued changes oldest first.
   * Stops immediately on network drop so remaining items replay later,
   * and halts per-job on 409 VersionConflict while reloading server state.
   */
  async flushOutbox(transport: SyncTransport): Promise<FlushResult> {
    const pending = await this.driver.listPendingMutations();
    const blockedJobs = new Set<string>();
    const conflicts: { bookingId: string; reason: string }[] = [];
    let appliedCount = 0;

    for (const item of pending) {
      if (blockedJobs.has(item.bookingId)) {
        continue;
      }

      try {
        if (item.kind === 'status') {
          const parsed = JSON.parse(item.payloadJson) as {
            status: 'en_route' | 'in_progress' | 'done';
          };
          const updated = await transport.replayStatus(
            item.bookingId,
            item.mutationId,
            item.baseVersion ?? 1,
            parsed.status,
          );
          await this.driver.removeMutation(item.mutationId);
          // Only overwrite cached job once this job's remaining status queue is empty
          const remaining = await this.driver.countPendingForJob(item.bookingId);
          if (remaining === 0) {
            await this.driver.upsertSingleJobFromServer(updated, null);
          }
          appliedCount += 1;
        } else if (item.kind === 'photo') {
          const parsed = JSON.parse(item.payloadJson) as {
            localUri: string;
            mimeType: string;
          };
          const res = await transport.uploadPhoto(
            item.bookingId,
            item.mutationId,
            parsed.localUri,
            parsed.mimeType,
          );
          await this.driver.markAttachmentSynced(item.mutationId, res.url);
          await this.driver.removeMutation(item.mutationId);
          appliedCount += 1;
        } else if (item.kind === 'signature') {
          const parsed = JSON.parse(item.payloadJson) as UploadSignatureInput;
          const res = await transport.uploadSignature(item.bookingId, parsed);
          await this.driver.markAttachmentSynced(item.mutationId, res.url);
          await this.driver.removeMutation(item.mutationId);
          appliedCount += 1;
        }
      } catch (err) {
        if (err instanceof NetworkError) {
          return { appliedCount, stoppedByNetwork: true, conflicts };
        }
        if (err instanceof VersionConflictError) {
          blockedJobs.add(item.bookingId);
          const reason =
            err.current.status === 'cancelled'
              ? t('mobile.sync.conflictCancelled')
              : t('mobile.sync.conflictVersion', {
                  status: t(`status.${err.current.status}`),
                });
          await this.driver.removeMutationsForJob(item.bookingId);
          await this.driver.markAttachmentsConflictForJob(item.bookingId);
          await this.driver.upsertSingleJobFromServer(err.current, reason);
          conflicts.push({ bookingId: item.bookingId, reason });
          continue;
        }
        throw err;
      }
    }

    return { appliedCount, stoppedByNetwork: false, conflicts };
  }
}
