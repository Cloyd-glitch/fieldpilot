import {
  randomUUID,
} from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { and, asc, eq, sql } from 'drizzle-orm';
import {
  applyStatus,
  bookingAttachments,
  bookings,
  customers,
  processedMutations,
  webhookDeliveries,
  webhookSubscriptions,
  VersionConflict,
  withTenant,
} from '@fieldpilot/db';
import type {
  BookingStatus,
  CreateBooking,
  Role,
  UpdateBooking,
  UploadSignatureInput,
} from '@fieldpilot/shared';
import { z } from 'zod';
import { getPgErrorCode } from '../db/pg-error.util.js';
import {
  detectImageMimeType,
  MAX_PHOTO_BYTES,
  readBusinessFile,
  saveBusinessFile,
} from './uploads.util.js';

const ALLOWED_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  draft: ['booked', 'cancelled'],
  booked: ['assigned', 'cancelled'],
  assigned: ['booked', 'en_route', 'cancelled'],
  en_route: ['in_progress'],
  in_progress: ['done'],
  done: [],
  cancelled: [],
};

const TECHNICIAN_ALLOWED_TARGETS = new Set<BookingStatus>([
  'en_route',
  'in_progress',
  'done',
]);

function assertUuid(id: string, message = 'Booking not found'): void {
  if (!z.uuid().safeParse(id).success) {
    throw new NotFoundException(message);
  }
}

@Injectable()
export class BookingsService {
  list(businessId: string, userId: string, role: Role) {
    return withTenant(businessId, (tx) => {
      const base = tx
        .select({
          id: bookings.id,
          businessId: bookings.businessId,
          customerId: bookings.customerId,
          technicianId: bookings.technicianId,
          status: bookings.status,
          startsAt: bookings.startsAt,
          endsAt: bookings.endsAt,
          version: bookings.version,
          serviceType: bookings.serviceType,
          units: bookings.units,
          serviceAddress: bookings.serviceAddress,
          customerName: customers.name,
          customerPhone: customers.phone,
          customerAddress: sql<string | null>`coalesce(${bookings.serviceAddress}, ${customers.address})`,
        })
        .from(bookings)
        .leftJoin(
          customers,
          and(
            eq(customers.businessId, bookings.businessId),
            eq(customers.id, bookings.customerId),
          ),
        );

      if (role === 'technician') {
        return base
          .where(eq(bookings.technicianId, userId))
          .orderBy(asc(bookings.startsAt));
      }
      return base.orderBy(asc(bookings.startsAt));
    });
  }

  async getById(businessId: string, userId: string, role: Role, id: string) {
    assertUuid(id);
    return withTenant(businessId, async (tx) => {
      const condition =
        role === 'technician'
          ? and(eq(bookings.id, id), eq(bookings.technicianId, userId))
          : eq(bookings.id, id);

      const rows = await tx
        .select({
          id: bookings.id,
          businessId: bookings.businessId,
          customerId: bookings.customerId,
          technicianId: bookings.technicianId,
          status: bookings.status,
          startsAt: bookings.startsAt,
          endsAt: bookings.endsAt,
          version: bookings.version,
          serviceType: bookings.serviceType,
          units: bookings.units,
          serviceAddress: bookings.serviceAddress,
          customerName: customers.name,
          customerPhone: customers.phone,
          customerAddress: sql<string | null>`coalesce(${bookings.serviceAddress}, ${customers.address})`,
        })
        .from(bookings)
        .leftJoin(
          customers,
          and(
            eq(customers.businessId, bookings.businessId),
            eq(customers.id, bookings.customerId),
          ),
        )
        .where(condition)
        .limit(1);

      const booking = rows[0];
      if (!booking) {
        throw new NotFoundException('Booking not found');
      }

      const attachments = await tx
        .select({
          id: bookingAttachments.id,
          kind: bookingAttachments.kind,
          mimeType: bookingAttachments.mimeType,
          sizeBytes: bookingAttachments.sizeBytes,
          createdAt: bookingAttachments.createdAt,
        })
        .from(bookingAttachments)
        .where(eq(bookingAttachments.bookingId, booking.id))
        .orderBy(asc(bookingAttachments.createdAt));

      return {
        ...booking,
        attachments: attachments.map((a) => ({
          ...a,
          url: `/uploads/${a.id}`,
        })),
      };
    });
  }

  async create(businessId: string, input: CreateBooking) {
    try {
      const created = await withTenant(businessId, async (tx) => {
        const [booking] = await tx
          .insert(bookings)
          .values({
            businessId,
            customerId: input.customerId,
            technicianId: input.technicianId ?? null,
            status: input.technicianId ? 'assigned' : 'booked',
            startsAt: new Date(input.startsAt),
            endsAt: new Date(input.endsAt),
            serviceType: input.serviceType,
            units: input.units,
            serviceAddress: input.serviceAddress,
          })
          .returning();
        const [subscription] = await tx.select().from(webhookSubscriptions)
          .where(eq(webhookSubscriptions.businessId, businessId));
        if (subscription) {
          const eventId = randomUUID();
          await tx.insert(webhookDeliveries).values({
            id: eventId, businessId, url: subscription.url, encryptedSecret: subscription.encryptedSecret,
            payload: JSON.stringify({ id: eventId, type: 'booking.created', data: {
              id: booking.id, status: booking.status, startsAt: booking.startsAt, endsAt: booking.endsAt,
            } }),
          });
        }
        return booking;
      });
      return created;
    } catch (error) {
      const code = getPgErrorCode(error);
      if (code === '23P01') {
        throw new ConflictException('Technician already has an overlapping booking');
      }
      if (code === '23503') {
        throw new BadRequestException('Invalid customer or technician reference');
      }
      throw error;
    }
  }

  async update(businessId: string, id: string, input: UpdateBooking) {
    assertUuid(id);
    try {
      return await withTenant(businessId, async (tx) => {
        const [existing] = await tx
          .select()
          .from(bookings)
          .where(eq(bookings.id, id))
          .limit(1);

        if (!existing) {
          throw new NotFoundException('Booking not found');
        }

        const nextStartsAt = input.startsAt ? new Date(input.startsAt) : existing.startsAt;
        const nextEndsAt = input.endsAt ? new Date(input.endsAt) : existing.endsAt;
        if (nextEndsAt.getTime() <= nextStartsAt.getTime()) {
          throw new BadRequestException('endsAt must be after startsAt');
        }

        const nextTechnicianId =
          input.technicianId !== undefined ? input.technicianId : existing.technicianId;

        let nextStatus = existing.status;
        if (existing.status === 'booked' && nextTechnicianId) {
          nextStatus = 'assigned';
        } else if (existing.status === 'assigned' && nextTechnicianId === null) {
          nextStatus = 'booked';
        }

        const [updated] = await tx
          .update(bookings)
          .set({
            technicianId: nextTechnicianId,
            startsAt: nextStartsAt,
            endsAt: nextEndsAt,
            status: nextStatus,
            version: existing.version + 1,
          })
          .where(eq(bookings.id, id))
          .returning();

        return updated;
      });
    } catch (error) {
      const code = getPgErrorCode(error);
      if (code === '23P01') {
        throw new ConflictException('Technician already has an overlapping booking');
      }
      if (code === '23503') {
        throw new BadRequestException('Invalid technician reference');
      }
      throw error;
    }
  }

  async updateStatus(
    businessId: string,
    userId: string,
    role: Role,
    id: string,
    targetStatus: BookingStatus,
    mutationId?: string,
    baseVersion?: number,
  ) {
    assertUuid(id);

    if (mutationId !== undefined && baseVersion !== undefined) {
      if (
        targetStatus !== 'en_route' &&
        targetStatus !== 'in_progress' &&
        targetStatus !== 'done'
      ) {
        throw new ForbiddenException('Technicians can only update job progress');
      }

      const existing = await withTenant(businessId, async (tx) => {
        const condition =
          role === 'technician'
            ? and(eq(bookings.id, id), eq(bookings.technicianId, userId))
            : eq(bookings.id, id);
        const [row] = await tx.select().from(bookings).where(condition).limit(1);
        return row;
      });

      if (!existing || !existing.technicianId) {
        throw new NotFoundException('Booking not found');
      }

      try {
        const outcome = await applyStatus({
          businessId,
          technicianId: role === 'technician' ? userId : existing.technicianId,
          bookingId: id,
          mutationId,
          baseVersion,
          status: targetStatus,
        });

        const latest = await this.getById(businessId, userId, role, id);
        return {
          ...latest,
          idempotentReplay: outcome === 'already-applied',
        };
      } catch (error) {
        if (error instanceof VersionConflict) {
          const current = await this.getById(businessId, userId, role, id);
          throw new ConflictException({
            statusCode: 409,
            error: 'VersionConflict',
            message: `Booking changed on server (status: ${current.status}, version: ${current.version})`,
            current,
          });
        }
        throw error;
      }
    }

    return withTenant(businessId, async (tx) => {
      const [existing] = await tx
        .select()
        .from(bookings)
        .where(eq(bookings.id, id))
        .limit(1);

      if (!existing) {
        throw new NotFoundException('Booking not found');
      }

      if (role === 'technician') {
        if (existing.technicianId !== userId) {
          throw new NotFoundException('Booking not found');
        }
        if (!TECHNICIAN_ALLOWED_TARGETS.has(targetStatus)) {
          throw new ForbiddenException('Technicians can only update job progress');
        }
      }

      const allowed = ALLOWED_TRANSITIONS[existing.status];
      if (!allowed.includes(targetStatus)) {
        throw new BadRequestException(
          `Cannot transition booking from ${existing.status} to ${targetStatus}`,
        );
      }

      if (targetStatus === 'assigned' && !existing.technicianId) {
        throw new BadRequestException('Assign a technician before marking assigned');
      }

      const [updated] = await tx
        .update(bookings)
        .set({
          status: targetStatus,
          version: existing.version + 1,
        })
        .where(eq(bookings.id, id))
        .returning();

      return updated;
    });
  }

  async uploadPhoto(
    businessId: string,
    userId: string,
    role: Role,
    bookingId: string,
    mutationId: string,
    fileBuffer: Buffer | undefined,
  ) {
    assertUuid(bookingId);
    if (!z.uuid().safeParse(mutationId).success) {
      throw new BadRequestException('mutationId must be a valid UUID');
    }
    if (!fileBuffer || fileBuffer.length === 0) {
      throw new BadRequestException('Photo file is required');
    }
    if (fileBuffer.length > MAX_PHOTO_BYTES) {
      throw new PayloadTooLargeException('Photo exceeds 5 MB limit');
    }

    const detected = detectImageMimeType(fileBuffer);
    if (!detected) {
      throw new BadRequestException('Photo must be a valid JPEG, PNG, or WebP image');
    }

    return withTenant(businessId, async (tx) => {
      const condition =
        role === 'technician'
          ? and(eq(bookings.id, bookingId), eq(bookings.technicianId, userId))
          : eq(bookings.id, bookingId);
      const [booking] = await tx.select().from(bookings).where(condition).limit(1);
      if (!booking) {
        throw new NotFoundException('Booking not found');
      }
      if (booking.status === 'cancelled') {
        throw new ConflictException({
          statusCode: 409,
          error: 'VersionConflict',
          message: 'Booking was cancelled and no longer accepts photos',
          current: booking,
        });
      }

      const fresh = await tx
        .insert(processedMutations)
        .values({ businessId, mutationId })
        .onConflictDoNothing()
        .returning();

      if (fresh.length === 0) {
        const [existing] = await tx
          .select()
          .from(bookingAttachments)
          .where(and(
            eq(bookingAttachments.mutationId, mutationId),
            eq(bookingAttachments.bookingId, bookingId),
            eq(bookingAttachments.kind, 'photo'),
          ))
          .limit(1);
        if (!existing) {
          throw new ConflictException('Mutation already used for another operation');
        }
        return {
          ...existing,
          url: `/uploads/${existing.id}`,
          idempotentReplay: true,
        };
      }

      const fileName = await saveBusinessFile(businessId, detected.ext, fileBuffer);
      const [created] = await tx
        .insert(bookingAttachments)
        .values({
          businessId,
          bookingId,
          technicianId: userId,
          mutationId,
          kind: 'photo',
          fileName,
          mimeType: detected.mimeType,
          sizeBytes: fileBuffer.length,
        })
        .returning();

      return {
        ...created,
        url: `/uploads/${created.id}`,
        idempotentReplay: false,
      };
    });
  }

  async uploadSignature(
    businessId: string,
    userId: string,
    role: Role,
    bookingId: string,
    input: UploadSignatureInput,
  ) {
    assertUuid(bookingId);

    return withTenant(businessId, async (tx) => {
      const condition =
        role === 'technician'
          ? and(eq(bookings.id, bookingId), eq(bookings.technicianId, userId))
          : eq(bookings.id, bookingId);
      const [booking] = await tx.select().from(bookings).where(condition).limit(1);
      if (!booking) {
        throw new NotFoundException('Booking not found');
      }
      if (booking.status === 'cancelled') {
        throw new ConflictException({
          statusCode: 409,
          error: 'VersionConflict',
          message: 'Booking was cancelled and no longer accepts signatures',
          current: booking,
        });
      }

      const fresh = await tx
        .insert(processedMutations)
        .values({ businessId, mutationId: input.mutationId })
        .onConflictDoNothing()
        .returning();

      if (fresh.length === 0) {
        const [existing] = await tx
          .select()
          .from(bookingAttachments)
          .where(and(
            eq(bookingAttachments.mutationId, input.mutationId),
            eq(bookingAttachments.bookingId, bookingId),
            eq(bookingAttachments.kind, 'signature'),
          ))
          .limit(1);
        if (!existing) {
          throw new ConflictException('Mutation already used for another operation');
        }
        return {
          ...existing,
          url: `/uploads/${existing.id}`,
          idempotentReplay: true,
        };
      }

      const payload = Buffer.from(
        JSON.stringify({
          width: input.width,
          height: input.height,
          strokes: input.strokes,
        }),
        'utf8',
      );
      const fileName = await saveBusinessFile(businessId, 'json', payload);

      const [created] = await tx
        .insert(bookingAttachments)
        .values({
          businessId,
          bookingId,
          technicianId: userId,
          mutationId: input.mutationId,
          kind: 'signature',
          fileName,
          mimeType: 'application/json',
          sizeBytes: payload.length,
        })
        .returning();

      return {
        ...created,
        url: `/uploads/${created.id}`,
        idempotentReplay: false,
      };
    });
  }

  async getAttachmentFile(
    businessId: string,
    userId: string,
    role: Role,
    attachmentId: string,
  ) {
    assertUuid(attachmentId, 'Attachment not found');

    const record = await withTenant(businessId, async (tx) => {
      const [row] = await tx
        .select({
          fileName: bookingAttachments.fileName,
          mimeType: bookingAttachments.mimeType,
          bookingTechnicianId: bookings.technicianId,
        })
        .from(bookingAttachments)
        .innerJoin(
          bookings,
          and(
            eq(bookings.businessId, bookingAttachments.businessId),
            eq(bookings.id, bookingAttachments.bookingId),
          ),
        )
        .where(eq(bookingAttachments.id, attachmentId))
        .limit(1);
      return row;
    });

    if (!record) {
      throw new NotFoundException('Attachment not found');
    }
    if (role === 'technician' && record.bookingTechnicianId !== userId) {
      throw new NotFoundException('Attachment not found');
    }

    const buffer = await readBusinessFile(businessId, record.fileName);
    if (!buffer) {
      throw new NotFoundException('Attachment not found');
    }
    return { buffer, mimeType: record.mimeType };
  }
}
