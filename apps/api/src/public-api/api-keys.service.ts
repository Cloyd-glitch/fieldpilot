import { Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { apiKeys, withTenant } from '@fieldpilot/db';
import { eq } from 'drizzle-orm';
import { z } from 'zod';

const hash = (key: string) => createHash('sha256').update(key).digest('hex');

@Injectable()
export class ApiKeysService {
  list(businessId: string) {
    return withTenant(businessId, (tx) => tx.select({
      id: apiKeys.id, name: apiKeys.name, createdAt: apiKeys.createdAt, revokedAt: apiKeys.revokedAt,
    }).from(apiKeys));
  }
  async create(businessId: string, name: string) {
    const key = 'fp_' + businessId + '.' + randomBytes(32).toString('base64url');
    const [row] = await withTenant(businessId, (tx) => tx.insert(apiKeys)
      .values({ businessId, name, keyHash: hash(key) }).returning({ id: apiKeys.id }));
    return { id: row.id, key };
  }
  async revoke(businessId: string, id: string) {
    if (!z.uuid().safeParse(id).success) throw new NotFoundException('Key not found');
    const rows = await withTenant(businessId, (tx) => tx.update(apiKeys)
      .set({ revokedAt: new Date() }).where(eq(apiKeys.id, id)).returning({ id: apiKeys.id }));
    if (!rows.length) throw new NotFoundException('Key not found');
    return { ok: true };
  }
  async authenticate(key: string) {
    const match = /^fp_([0-9a-f-]{36})\.([A-Za-z0-9_-]{43})$/.exec(key);
    if (!match || !z.uuid().safeParse(match[1]).success) return null;
    const businessId = match[1];
    return withTenant(businessId, async (tx) => {
      const [row] = await tx.select().from(apiKeys).where(eq(apiKeys.keyHash, hash(key))).for('update');
      if (!row || row.revokedAt) return null;
      const minute = Math.floor(Date.now() / 60000);
      const count = row.windowStart === minute ? row.requestCount : 0;
      if (count >= 60) return { limited: true as const, businessId };
      await tx.update(apiKeys).set({ windowStart: minute, requestCount: count + 1 }).where(eq(apiKeys.id, row.id));
      return { limited: false as const, businessId };
    });
  }
}
