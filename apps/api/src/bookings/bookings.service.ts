import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';
import { bookings, withTenant } from '@fieldpilot/db';
import type {
  BookingStatus,
  CreateBooking,
  Role,
  UpdateBooking,
} from '@fieldpilot/shared';
import { z } from 'zod';
import { getPgErrorCode } from '../db/pg-error.util.js';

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

function assertUuid(id: string): void {
  if (!z.uuid().safeParse(id).success) {
    throw new NotFoundException('Booking not found');
  }
}

@Injectable()
export class BookingsService {
  list(businessId: string, userId: string, role: Role) {
    return withTenant(businessId, (tx) => {
      const base = tx.select().from(bookings);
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
    const rows = await withTenant(businessId, (tx) => {
      const condition =
        role === 'technician'
          ? and(eq(bookings.id, id), eq(bookings.technicianId, userId))
          : eq(bookings.id, id);
      return tx.select().from(bookings).where(condition).limit(1);
    });
    const booking = rows[0];
    if (!booking) {
      throw new NotFoundException('Booking not found');
    }
    return booking;
  }

  async create(businessId: string, input: CreateBooking) {
    try {
      const [created] = await withTenant(businessId, (tx) =>
        tx
          .insert(bookings)
          .values({
            businessId,
            customerId: input.customerId,
            technicianId: input.technicianId ?? null,
            status: input.technicianId ? 'assigned' : 'booked',
            startsAt: new Date(input.startsAt),
            endsAt: new Date(input.endsAt),
          })
          .returning(),
      );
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
  ) {
    assertUuid(id);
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
}
