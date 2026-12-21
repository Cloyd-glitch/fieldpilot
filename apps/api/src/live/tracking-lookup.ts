import { eq, sql } from 'drizzle-orm';
import { bookings, db, withTenant } from '@fieldpilot/db';
import { hashToken } from '../auth/session.guard.js';

export async function findTrackingLink(token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  return findTrackingHash(hashToken(token));
}

export async function findTrackingHash(tokenHash: string) {
  const result = await db.execute<{ booking_id: string; business_id: string; token_hash: string }>(
    sql`select * from public.lookup_tracking_link(${tokenHash})`,
  );
  const link = result.rows[0];
  return link ? { bookingId: link.booking_id, businessId: link.business_id, tokenHash: link.token_hash } : null;
}

export async function findActiveTrackingLink(token: string) {
  const link = await findTrackingLink(token);
  if (!link) return null;
  const [job] = await withTenant(link.businessId, (tx) => tx.select()
    .from(bookings).where(eq(bookings.id, link.bookingId)).limit(1));
  return job && job.status !== 'done' && job.status !== 'cancelled' ? link : null;
}
