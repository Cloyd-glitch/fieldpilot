import { BadRequestException, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { and, eq, lte } from 'drizzle-orm';
import { businesses, db, webhookDeliveries, webhookSubscriptions, withTenant } from '@fieldpilot/db';
import { decryptSecret, encryptSecret, resolveDestination, sendWebhook } from './webhook-security.js';

@Injectable()
export class OutgoingWebhooks implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private running = false;
  private readonly logger = new Logger(OutgoingWebhooks.name);
  onModuleInit() {
    if (process.env.WEBHOOKS_ENABLED !== 'true') return;
    this.timer = setInterval(() => void this.tick(), 5000);
    this.timer.unref();
    void this.tick();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  async configure(businessId: string, url: string) {
    try { await resolveDestination(url); } catch { throw new BadRequestException('Webhook URL is not allowed'); }
    const secret = randomBytes(32).toString('base64url');
    let encryptedSecret: string;
    try { encryptedSecret = encryptSecret(secret); }
    catch { throw new BadRequestException('Webhook encryption key is not configured'); }
    await withTenant(businessId, (tx) => tx.insert(webhookSubscriptions).values({ businessId, url, encryptedSecret })
      .onConflictDoUpdate({ target: webhookSubscriptions.businessId, set: { url, encryptedSecret } }));
    return { secret };
  }

  async tick() {
    if (this.running) return;
    this.running = true;
    try {
      const tenants = await db.select({ id: businesses.id }).from(businesses);
      for (const tenant of tenants) {
        // Claim with a lease so another worker cannot send concurrently.
        const claimed = await withTenant(tenant.id, async (tx) => {
          const [row] = await tx.select().from(webhookDeliveries).where(and(
            eq(webhookDeliveries.state, 'pending'), lte(webhookDeliveries.nextAttempt, new Date()),
          )).limit(1).for('update', { skipLocked: true });
          if (!row) return null;
          if (row.attempts >= 5) {
            await tx.update(webhookDeliveries).set({ state: 'failed' }).where(eq(webhookDeliveries.id, row.id));
            return null;
          }
          const attempts = row.attempts + 1;
          await tx.update(webhookDeliveries).set({ attempts, nextAttempt: new Date(Date.now() + 60000 * 2 ** (attempts - 1)) })
            .where(eq(webhookDeliveries.id, row.id));
          return { ...row, attempts };
        });
        if (!claimed) continue;
        try {
          await sendWebhook(claimed.url, claimed.payload, decryptSecret(claimed.encryptedSecret));
          await withTenant(tenant.id, (tx) => tx.update(webhookDeliveries).set({ state: 'sent' })
            .where(eq(webhookDeliveries.id, claimed.id)));
        } catch {
          if (claimed.attempts >= 5) await withTenant(tenant.id, (tx) => tx.update(webhookDeliveries)
            .set({ state: 'failed' }).where(eq(webhookDeliveries.id, claimed.id)));
          this.logger.warn('Webhook attempt failed; delivery remains recorded.');
        }
      }
    } catch { this.logger.warn('Webhook reconciliation failed.'); }
    finally { this.running = false; }
  }
}
