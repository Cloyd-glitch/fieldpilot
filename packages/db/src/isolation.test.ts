import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { db, pool, withTenant } from './db.js';
import { businesses, users, memberships, customers, bookings } from './schema.js';

let a: string, b: string, anaId: string, techId: string;

beforeAll(async () => {
  [a, b] = (await db.insert(businesses).values([{ name: 'A' }, { name: 'B' }]).returning())
    .map((r) => r.id);
  const [tech] = await db
    .insert(users)
    .values({ email: `tech-${Date.now()}@example.test`, passwordHash: 'x' })
    .returning();
  techId = tech.id;
  await db.insert(memberships).values({ businessId: a, userId: techId, role: 'technician' });
  const [ana] = await withTenant(a, (tx) =>
    tx.insert(customers).values({ businessId: a, name: 'Ana' }).returning(),
  );
  anaId = ana.id;
});

afterAll(() => pool.end());

const slot = (from: number, to: number) => ({
  startsAt: new Date(Date.UTC(2027, 0, 4, from)),
  endsAt: new Date(Date.UTC(2027, 0, 4, to)),
});

describe('tenant isolation', () => {
  it('B cannot read A rows', async () => {
    const rows = await withTenant(b, (tx) =>
      tx.select().from(customers).where(eq(customers.id, anaId)),
    );
    expect(rows).toHaveLength(0);
  });

  it('no tenant set means no rows', async () => {
    expect(await db.select().from(customers)).toHaveLength(0);
  });

  it('B cannot write a row labelled as A', async () => {
    await expect(
      withTenant(b, (tx) => tx.insert(customers).values({ businessId: a, name: 'X' })),
    ).rejects.toThrow();
  });

  it('B cannot update A rows', async () => {
    const rows = await withTenant(b, (tx) =>
      tx.update(customers).set({ name: 'hacked' }).where(eq(customers.id, anaId)).returning(),
    );
    expect(rows).toHaveLength(0);
  });

  it('B booking cannot point at A customer', async () => {
    await expect(
      withTenant(b, (tx) =>
        tx.insert(bookings).values({ businessId: b, customerId: anaId, ...slot(1, 2) }),
      ),
    ).rejects.toThrow();
  });
});

describe('scheduling rules', () => {
  const book = (from: number, to: number) =>
    withTenant(a, (tx) =>
      tx.insert(bookings).values({
        businessId: a,
        customerId: anaId,
        technicianId: techId,
        status: 'assigned',
        ...slot(from, to),
      }),
    );

  it('rejects overlapping jobs, allows back-to-back jobs', async () => {
    await book(1, 3);
    await expect(book(2, 4)).rejects.toThrow();
    await expect(book(3, 4)).resolves.toBeDefined();
  });

  it('rejects an end time before the start time', async () => {
    await expect(book(9, 8)).rejects.toThrow();
  });
});
