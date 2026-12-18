import { and, eq, sql } from 'drizzle-orm';
import { withTenant } from './db.js';
import { bookings, processedMutations } from './schema.js';

export class VersionConflict extends Error {}

export type StatusChange = {
  businessId: string;
  technicianId: string;
  bookingId: string;
  mutationId: string;
  baseVersion: number;
  status: 'en_route' | 'in_progress' | 'done';
};

const comesFrom = {
  en_route: 'assigned',
  in_progress: 'en_route',
  done: 'in_progress',
} as const;

export function applyStatus(c: StatusChange) {
  return withTenant(c.businessId, async (tx) => {
    const fresh = await tx
      .insert(processedMutations)
      .values({ businessId: c.businessId, mutationId: c.mutationId })
      .onConflictDoNothing()
      .returning();
    if (fresh.length === 0) return 'already-applied' as const;

    const changed = await tx
      .update(bookings)
      .set({ status: c.status, version: sql`${bookings.version} + 1` })
      .where(
        and(
          eq(bookings.id, c.bookingId),
          eq(bookings.technicianId, c.technicianId),
          eq(bookings.version, c.baseVersion),
          eq(bookings.status, comesFrom[c.status]),
        ),
      )
      .returning();

    // Throwing rolls back the whole transaction, including the insert above
    if (changed.length === 0) throw new VersionConflict();
    return 'applied' as const;
  });
}
