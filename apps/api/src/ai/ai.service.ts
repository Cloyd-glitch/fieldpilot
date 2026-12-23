import { HttpException, HttpStatus, Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { aiUsage, businesses, plans, withTenant } from '@fieldpilot/db';
import { BookingDraft, formatDateKey } from '@fieldpilot/shared';
import { eq, lt, sql } from 'drizzle-orm';
import { AI_PROVIDER, type AiProvider } from './ai-provider.js';

@Injectable()
export class AiService {
  constructor(@Inject(AI_PROVIDER) private readonly provider: AiProvider) {}

  async extract(businessId: string, timeZone: string, message: string) {
    const now = new Date();
    const month = formatDateKey(now, timeZone).slice(0, 7);
    const configuredLimit = Number(process.env.AI_MONTHLY_LIMIT ?? 100);
    if (!Number.isSafeInteger(configuredLimit) || configuredLimit < 1) {
      throw new ServiceUnavailableException('AI limit is not configured');
    }
    // Count attempts before calling the provider. The conditional upsert is atomic.
    const accepted = await withTenant(businessId, async (tx) => {
      const [plan] = await tx.select({ limit: plans.monthlyAiLimit }).from(businesses)
        .innerJoin(plans, eq(businesses.planId, plans.id)).where(eq(businesses.id, businessId));
      const limit = Math.min(configuredLimit, plan?.limit ?? 0);
      if (limit < 1) return false;
      const rows = await tx.insert(aiUsage).values({ businessId, month, count: 1 })
        .onConflictDoUpdate({
          target: [aiUsage.businessId, aiUsage.month],
          set: { count: sql`${aiUsage.count} + 1` },
          setWhere: lt(aiUsage.count, limit),
        }).returning({ count: aiUsage.count });
      return rows.length > 0;
    });
    if (!accepted) throw new HttpException('Monthly AI limit reached. Use manual booking.', HttpStatus.TOO_MANY_REQUESTS);
    try {
      const result = BookingDraft.safeParse(await this.provider.extract(message, { now, timeZone }));
      if (!result.success) throw new Error('Invalid draft');
      return result.data;
    } catch {
      throw new ServiceUnavailableException('Could not read the draft. Use manual booking or try again.');
    }
  }
}
