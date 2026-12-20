import type { BookingStatus, UploadSignatureInput } from '@fieldpilot/shared';
import type { RemoteBooking } from '../api';

export interface CachedJob {
  id: string;
  businessId: string;
  customerId: string;
  customerName: string;
  customerPhone: string | null;
  customerAddress: string | null;
  technicianId: string | null;
  status: BookingStatus;
  startsAt: string;
  endsAt: string;
  version: number;
  conflictReason: string | null;
  updatedAt: string;
}

export type OutboxKind = 'status' | 'photo' | 'signature';

export interface OutboxMutation {
  mutationId: string;
  bookingId: string;
  kind: OutboxKind;
  baseVersion: number | null;
  payloadJson: string;
  createdAt: number;
}

export type AttachmentSyncState = 'waiting' | 'synced' | 'conflict';

export interface LocalAttachment {
  mutationId: string;
  bookingId: string;
  kind: 'photo' | 'signature';
  localUri: string | null;
  mimeType: string;
  strokesJson: string | null;
  syncState: AttachmentSyncState;
  serverUrl: string | null;
  createdAt: number;
}

export interface OfflineDbDriver {
  init(): Promise<void>;
  listJobs(): Promise<CachedJob[]>;
  getJob(bookingId: string): Promise<CachedJob | null>;
  upsertJobsFromServer(jobs: RemoteBooking[]): Promise<void>;
  upsertSingleJobFromServer(job: RemoteBooking, conflictReason?: string | null): Promise<void>;
  updateLocalJob(
    bookingId: string,
    patch: Partial<Pick<CachedJob, 'status' | 'version' | 'conflictReason'>>,
  ): Promise<void>;
  enqueueMutation(mutation: OutboxMutation): Promise<void>;
  queueStatusMutation(mutation: OutboxMutation, status: CachedJob['status']): Promise<void>;
  queueAttachmentMutation(mutation: OutboxMutation, attachment: LocalAttachment): Promise<void>;
  listPendingMutations(): Promise<OutboxMutation[]>;
  removeMutation(mutationId: string): Promise<void>;
  removeMutationsForJob(bookingId: string): Promise<void>;
  archiveMutationsForJob(bookingId: string): Promise<void>;
  listConflictedMutationsForJob(bookingId: string): Promise<OutboxMutation[]>;
  countPendingMutations(): Promise<number>;
  countPendingForJob(bookingId: string): Promise<number>;
  upsertAttachment(attachment: LocalAttachment): Promise<void>;
  listAttachmentsForJob(bookingId: string): Promise<LocalAttachment[]>;
  markAttachmentSynced(mutationId: string, serverUrl: string): Promise<void>;
  markAttachmentsConflictForJob(bookingId: string): Promise<void>;
  clearAll(): Promise<void>;
}

export interface SyncTransport {
  replayStatus(
    bookingId: string,
    mutationId: string,
    baseVersion: number,
    status: 'en_route' | 'in_progress' | 'done',
  ): Promise<RemoteBooking>;
  uploadPhoto(
    bookingId: string,
    mutationId: string,
    localUri: string,
    mimeType: string,
  ): Promise<{ id: string; url: string }>;
  uploadSignature(
    bookingId: string,
    payload: UploadSignatureInput,
  ): Promise<{ id: string; url: string }>;
}
