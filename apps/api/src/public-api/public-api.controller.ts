import { Body, Controller, Get, Param, Post, Put, Req, UseGuards } from '@nestjs/common';
import { CreateBooking } from '@fieldpilot/shared';
import { z } from 'zod';
import { CurrentSession, Roles } from '../auth/auth.decorators.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { SessionGuard } from '../auth/session.guard.js';
import type { SessionContext } from '../auth/session.types.js';
import { BookingsService } from '../bookings/bookings.service.js';
import { LiveGateway } from '../live/live.gateway.js';
import { ApiKeysService } from './api-keys.service.js';
import { ApiKeyGuard, type KeyRequest } from './api-key.guard.js';
import { OutgoingWebhooks } from './outgoing-webhooks.js';

const KeyName = z.object({ name: z.string().trim().min(1).max(80) });

@Controller('api-keys')
@UseGuards(SessionGuard, RolesGuard)
@Roles('owner')
export class ApiKeysController {
  constructor(private readonly keys: ApiKeysService, private readonly webhooks: OutgoingWebhooks) {}
  @Put('webhook')
  configureWebhook(@CurrentSession() session: SessionContext, @Body({ schema: z.object({ url: z.url().max(2048) }) }) body: { url: string }) {
    return this.webhooks.configure(session.businessId, body.url);
  }
  @Get()
  list(@CurrentSession() session: SessionContext) { return this.keys.list(session.businessId); }
  @Post()
  create(@CurrentSession() session: SessionContext, @Body({ schema: KeyName }) body: z.infer<typeof KeyName>) {
    return this.keys.create(session.businessId, body.name);
  }
  @Post(':id/revoke')
  revoke(@CurrentSession() session: SessionContext, @Param('id') id: string) { return this.keys.revoke(session.businessId, id); }
}

@Controller('v1/bookings')
@UseGuards(ApiKeyGuard)
export class PublicBookingsController {
  constructor(private readonly bookings: BookingsService, private readonly live: LiveGateway) {}
  @Get()
  list(@Req() req: KeyRequest) { return this.bookings.list(req.apiBusinessId!, '', 'dispatcher'); }
  @Post()
  async create(@Req() req: KeyRequest, @Body({ schema: CreateBooking }) body: CreateBooking) {
    const booking = await this.bookings.create(req.apiBusinessId!, body);
    await this.live.notify(booking);
    return booking;
  }
}
