import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { financeDocuments, paymentEvents, withTenant } from '@fieldpilot/db';
import { financeTotal, type CreateFinanceDocument } from '@fieldpilot/shared';
import { z } from 'zod';

function documentId(id: string) {
  if (!z.uuid().safeParse(id).success) throw new NotFoundException('Document not found');
}

@Injectable()
export class FinanceService {
  list(businessId: string) {
    return withTenant(businessId, (tx) => tx.select().from(financeDocuments));
  }

  async create(businessId: string, input: CreateFinanceDocument) {
    let total: number;
    try { total = financeTotal(input.lines, input.discountBps); }
    catch { throw new BadRequestException('The total is outside the supported range'); }
    try {
      return await withTenant(businessId, async (tx) => {
        const [row] = await tx.insert(financeDocuments).values({
          businessId, customerId: input.customerId, kind: input.kind,
          lines: JSON.stringify(input.lines), discountBps: input.discountBps,
          totalCentavos: total, dueDate: input.dueDate ?? null,
        }).returning();
        return row;
      });
    } catch (error) {
      const cause = (error as { cause?: { code?: string } }).cause;
      if (cause?.code === '23503') throw new BadRequestException('Customer not found');
      throw error;
    }
  }

  async transition(businessId: string, id: string, status: 'sent' | 'void' | 'paid') {
    documentId(id);
    return withTenant(businessId, async (tx) => {
      const [row] = await tx.select().from(financeDocuments).where(eq(financeDocuments.id, id)).for('update');
      if (!row) throw new NotFoundException('Document not found');
      if (row.status === status) return row;
      const allowed = (status === 'sent' && row.status === 'draft') ||
        (status === 'void' && (row.status === 'draft' || row.status === 'sent')) ||
        (status === 'paid' && row.kind === 'invoice' && row.status === 'sent' && row.totalCentavos === 0);
      if (!allowed) throw new ConflictException('This status change is not available');
      const [updated] = await tx.update(financeDocuments).set({ status }).where(eq(financeDocuments.id, id)).returning();
      return updated;
    });
  }

  async attachIntent(businessId: string, id: string, create: (amount: number) => Promise<string>) {
    documentId(id);
    return withTenant(businessId, async (tx) => {
      const [row] = await tx.select().from(financeDocuments).where(eq(financeDocuments.id, id)).for('update');
      if (!row || row.kind !== 'invoice') throw new NotFoundException('Invoice not found');
      if (row.status !== 'sent' || row.totalCentavos <= 0) throw new ConflictException('A sent, positive invoice is required');
      if (row.paymentIntentId) return { paymentIntentId: row.paymentIntentId };
      const paymentIntentId = await create(row.totalCentavos);
      await tx.update(financeDocuments).set({ paymentIntentId }).where(eq(financeDocuments.id, id));
      return { paymentIntentId };
    });
  }

  async applyPayment(input: { businessId: string; invoiceId: string; eventId: string; intentId: string; amount: number; currency: string }) {
    documentId(input.invoiceId);
    if (!z.uuid().safeParse(input.businessId).success) throw new BadRequestException('Invalid business');
    return withTenant(input.businessId, async (tx) => {
      const [row] = await tx.select().from(financeDocuments)
        .where(eq(financeDocuments.id, input.invoiceId)).for('update');
      if (!row || row.kind !== 'invoice') throw new NotFoundException('Invoice not found');
      const [seen] = await tx.select().from(paymentEvents).where(and(
        eq(paymentEvents.eventId, input.eventId), eq(paymentEvents.invoiceId, row.id),
      ));
      if (seen) return { duplicate: true };
      if (row.paymentIntentId !== input.intentId || row.totalCentavos !== input.amount ||
          row.currency !== input.currency || row.status !== 'sent') {
        throw new BadRequestException('Payment does not match a sent invoice');
      }
      await tx.insert(paymentEvents).values({ businessId: input.businessId, eventId: input.eventId, invoiceId: row.id });
      await tx.update(financeDocuments).set({ status: 'paid' }).where(eq(financeDocuments.id, row.id));
      return { duplicate: false };
    });
  }
}
