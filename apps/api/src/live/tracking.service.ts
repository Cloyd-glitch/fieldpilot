import {
  ConflictException, GoneException, Injectable, NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { bookingLocations, bookings, businesses, trackingLinks, withTenant } from '@fieldpilot/db';
import { hashToken } from '../auth/session.guard.js';
import { findTrackingLink } from './tracking-lookup.js';
import { LiveGateway } from './live.gateway.js';
import { z } from 'zod';

export const LocationInput = z.object({
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
});
export const BrandingInput = z.object({
  logoUrl: z.url().refine((url) => new URL(url).protocol === 'https:').nullable(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable(),
});

function validId(id: string) {
  if (!z.uuid().safeParse(id).success) throw new NotFoundException('Booking not found');
}

@Injectable()
export class TrackingService {
  constructor(private readonly live: LiveGateway) {}

  async issue(businessId: string, id: string) {
    validId(id);
    const token = randomBytes(32).toString('base64url');
    await withTenant(businessId, async (tx) => {
      const [job] = await tx.select().from(bookings).where(eq(bookings.id, id)).for('update');
      if (!job) throw new NotFoundException('Booking not found');
      if (job.status === 'done' || job.status === 'cancelled') {
        throw new GoneException('Tracking has expired');
      }
      await tx.insert(trackingLinks).values({ businessId, bookingId: id, tokenHash: hashToken(token) })
        .onConflictDoUpdate({ target: trackingLinks.bookingId, set: { tokenHash: hashToken(token) } });
    });
    return { token };
  }

  async read(token: string) {
    const link = await findTrackingLink(token);
    if (!link) throw new NotFoundException('Tracking link not found');
    return withTenant(link.businessId, async (tx) => {
      const [job] = await tx.select().from(bookings).where(eq(bookings.id, link.bookingId))
        .for('share');
      if (!job || job.status === 'done' || job.status === 'cancelled') {
        throw new GoneException('Tracking has expired');
      }
      const [business] = await tx.select({ name: businesses.name, timezone: businesses.timezone, logoUrl: businesses.brandLogoUrl,
        color: businesses.brandColor }).from(businesses)
        .where(eq(businesses.id, link.businessId));
      const [location] = job.status === 'en_route'
        ? await tx.select().from(bookingLocations).where(eq(bookingLocations.bookingId, job.id))
        : [];
      const fresh = location && Date.now() - location.updatedAt.getTime() < 120_000;
      return {
        businessName: business?.name ?? 'FieldPilot',
        timezone: business?.timezone ?? 'Asia/Manila',
        logoUrl: business?.logoUrl ?? null,
        color: business?.color ?? null,
        status: job.status,
        startsAt: job.startsAt,
        location: fresh ? { latitude: location.latitude, longitude: location.longitude,
          updatedAt: location.updatedAt } : null,
      };
    });
  }

  async setBranding(businessId: string, input: z.infer<typeof BrandingInput>) {
    await withTenant(businessId, (tx) => tx.update(businesses).set({
      brandLogoUrl: input.logoUrl, brandColor: input.color,
    }).where(eq(businesses.id, businessId)));
    return { ok: true };
  }

  async getBranding(businessId: string) {
    const [business] = await withTenant(businessId, (tx) => tx.select({
      logoUrl: businesses.brandLogoUrl, color: businesses.brandColor,
    }).from(businesses).where(eq(businesses.id, businessId)));
    return business ?? { logoUrl: null, color: null };
  }

  async setLocation(businessId: string, userId: string, id: string,
    location: z.infer<typeof LocationInput> | null) {
    validId(id);
    const job = await withTenant(businessId, async (tx) => {
      const [row] = await tx.select().from(bookings).where(and(
        eq(bookings.id, id), eq(bookings.technicianId, userId),
      )).for('update');
      if (!row) throw new NotFoundException('Booking not found');
      if (row.status !== 'en_route') throw new ConflictException('Location sharing is only available en route');
      if (location) {
        await tx.insert(bookingLocations).values({ businessId, bookingId: id, ...location })
          .onConflictDoUpdate({ target: bookingLocations.bookingId,
            set: { ...location, updatedAt: new Date() } });
      } else {
        await tx.delete(bookingLocations).where(eq(bookingLocations.bookingId, id));
      }
      return row;
    });
    await this.live.notify(job);
    return { ok: true };
  }
}
