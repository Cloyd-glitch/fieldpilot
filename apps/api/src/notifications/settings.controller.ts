import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { notificationJobs, notificationSettings, withTenant } from '@fieldpilot/db';
import { z } from 'zod';
import { CurrentSession, Roles } from '../auth/auth.decorators.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { SessionGuard } from '../auth/session.guard.js';
import type { SessionContext } from '../auth/session.types.js';

const Settings = z.object({ telegramChatId: z.string().regex(/^-?\d{1,20}$/) });

@Controller('notification-settings')
@UseGuards(SessionGuard, RolesGuard)
@Roles('owner')
export class NotificationSettingsController {
  @Get('jobs')
  jobs(@CurrentSession() session: SessionContext) {
    return withTenant(session.businessId, (tx) => tx.select().from(notificationJobs)
      .where(eq(notificationJobs.businessId, session.businessId)));
  }
  @Get()
  get(@CurrentSession() session: SessionContext) {
    return withTenant(session.businessId, async (tx) => {
      const [row] = await tx.select().from(notificationSettings)
        .where(eq(notificationSettings.businessId, session.businessId));
      return { telegramChatId: row?.telegramChatId ?? null };
    });
  }
  @Put()
  save(@CurrentSession() session: SessionContext, @Body({ schema: Settings }) body: z.infer<typeof Settings>) {
    return withTenant(session.businessId, async (tx) => {
      await tx.insert(notificationSettings).values({ businessId: session.businessId, ...body })
        .onConflictDoUpdate({ target: notificationSettings.businessId, set: body });
      return { ok: true };
    });
  }
}
