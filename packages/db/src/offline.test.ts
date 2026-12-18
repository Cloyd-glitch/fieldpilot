import { randomUUID } from 'node:crypto';
import { afterAll, expect, it } from 'vitest';
import { db, pool, withTenant } from './db.js';
import { applyStatus, VersionConflict } from './apply-status.js';
import { businesses, users, memberships, customers, bookings } from './schema.js';

afterAll(() => pool.end());

it('applies a replayed change once and rejects a stale one', async () => {
  const [biz] = await db.insert(businesses).values({ name: 'C' }).returning();
  const [tech] = await db
    .insert(users)
    .values({ email: `${randomUUID()}@example.test`, passwordHash: 'x' })
    .returning();
  await db.insert(memberships).values({ businessId: biz.id, userId: tech.id, role: 'technician' });

  const job = await withTenant(biz.id, async (tx) => {
    const [c] = await tx.insert(customers).values({ businessId: biz.id, name: 'Ben' }).returning();
    const [j] = await tx
      .insert(bookings)
      .values({
        businessId: biz.id,
        customerId: c.id,
        technicianId: tech.id,
        status: 'assigned',
        startsAt: new Date('2027-02-01T01:00:00Z'),
        endsAt: new Date('2027-02-01T02:00:00Z'),
      })
      .returning();
    return j;
  });

  const change = {
    businessId: biz.id,
    technicianId: tech.id,
    bookingId: job.id,
    mutationId: randomUUID(),
    baseVersion: 1,
    status: 'en_route' as const,
  };

  expect(await applyStatus(change)).toBe('applied');
  expect(await applyStatus(change)).toBe('already-applied');
  await expect(applyStatus({ ...change, mutationId: randomUUID() })).rejects.toBeInstanceOf(
    VersionConflict,
  );
});
