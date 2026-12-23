import { Injectable } from '@nestjs/common';
import { and, eq, inArray, lt } from 'drizzle-orm';
import { bookings, businesses, db, financeDocuments, notificationJobs, notificationSettings, withTenant } from '@fieldpilot/db';
import { formatDateKey } from '@fieldpilot/shared';
import { NotificationDelivery } from './notification-delivery.service.js';

@Injectable()
export class NotificationService {
  constructor(private readonly delivery: NotificationDelivery) {}

  // Reconciliation repairs a missed enqueue after an API or Redis restart.
  async reconcile(now = new Date(), businessId?: string, includeOverdue = true) {
    const tenants = await db.select({ id: businesses.id, timezone: businesses.timezone }).from(businesses)
      .where(businessId ? eq(businesses.id, businessId) : undefined);
    const pending: { businessId: string; key: string; dueAt: Date }[] = [];
    for (const tenant of tenants) {
      await withTenant(tenant.id, async (tx) => {
        const jobs = await tx.select().from(bookings).where(inArray(bookings.status, ['booked', 'assigned']));
        for (const job of jobs) {
          if (job.startsAt <= now) continue;
          const key = 'reminder-' + job.id + '-' + job.version;
          await tx.insert(notificationJobs).values({
            businessId: tenant.id, key, kind: 'reminder', subjectId: job.id, version: job.version,
            dueAt: new Date(job.startsAt.getTime() - 24 * 60 * 60 * 1000),
          }).onConflictDoNothing();
        }
        if (includeOverdue) {
          const today = formatDateKey(now, tenant.timezone);
          const invoices = await tx.select().from(financeDocuments).where(and(
            eq(financeDocuments.kind, 'invoice'), eq(financeDocuments.status, 'sent'),
            lt(financeDocuments.dueDate, today),
          ));
          for (const invoice of invoices) {
            await tx.insert(notificationJobs).values({
              businessId: tenant.id, key: 'overdue-' + invoice.id + '-' + today,
              kind: 'overdue', subjectId: invoice.id, dueAt: now,
            }).onConflictDoNothing();
          }
        }
        const rows = await tx.select().from(notificationJobs).where(eq(notificationJobs.state, 'pending'));
        pending.push(...rows.map(({ businessId, key, dueAt }) => ({ businessId, key, dueAt })));
      });
    }
    return pending;
  }

  async deliver(businessId: string, key: string, now = new Date()) {
    const claim = await withTenant(businessId, async (tx) => {
      const [job] = await tx.select().from(notificationJobs).where(eq(notificationJobs.key, key)).for('update');
      if (!job || job.state !== 'pending' || job.dueAt > now) return null;
      let message: string | null = null;
      if (job.kind === 'reminder') {
        const [booking] = await tx.select().from(bookings).where(eq(bookings.id, job.subjectId)).for('update');
        if (booking && booking.version === job.version && ['booked', 'assigned'].includes(booking.status) &&
            booking.startsAt > now) message = 'Job reminder: ' + booking.id + ' at ' + booking.startsAt.toISOString();
      } else {
        const [invoice] = await tx.select().from(financeDocuments).where(eq(financeDocuments.id, job.subjectId)).for('update');
        if (invoice?.kind === 'invoice' && invoice.status === 'sent') message = 'Overdue invoice: ' + invoice.id;
      }
      await tx.update(notificationJobs).set({ state: message ? 'sending' : 'skipped' })
        .where(eq(notificationJobs.key, key));
      if (!message) return null;
      const [settings] = await tx.select().from(notificationSettings).where(eq(notificationSettings.businessId, businessId));
      return { message, chatId: settings?.telegramChatId };
    });
    if (!claim) return;
    // An interrupted send stays in 'sending' for review. Automatic retry could duplicate a message.
    await this.delivery.send(claim.chatId, claim.message);
    await withTenant(businessId, (tx) => tx.update(notificationJobs).set({ state: 'sent', sentAt: now })
      .where(eq(notificationJobs.key, key)));
  }
}
