import {
  Body, Controller, Delete, Get, Header, HttpCode, Param, Patch, Post, UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { CurrentSession, Roles } from '../auth/auth.decorators.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { SessionGuard } from '../auth/session.guard.js';
import type { SessionContext } from '../auth/session.types.js';
import { BrandingInput, LocationInput, TrackingService } from './tracking.service.js';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';

@Controller()
export class TrackingController {
  constructor(private readonly tracking: TrackingService) {}

  @Get('business/branding')
  @UseGuards(SessionGuard, RolesGuard)
  @Roles('owner')
  @Header('Cache-Control', 'no-store')
  getBranding(@CurrentSession() session: SessionContext) {
    return this.tracking.getBranding(session.businessId);
  }

  @Patch('business/branding')
  @UseGuards(SessionGuard, RolesGuard)
  @Roles('owner')
  branding(@CurrentSession() session: SessionContext,
    @Body({ schema: BrandingInput }) body: z.infer<typeof BrandingInput>) {
    return this.tracking.setBranding(session.businessId, body);
  }

  @Post('bookings/:id/tracking')
  @UseGuards(SessionGuard, RolesGuard)
  @Roles('owner', 'dispatcher')
  @Header('Cache-Control', 'no-store')
  issue(@CurrentSession() session: SessionContext, @Param('id') id: string) {
    return this.tracking.issue(session.businessId, id);
  }

  @Get('tracking/:token')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Header('Cache-Control', 'no-store')
  @Header('Referrer-Policy', 'no-referrer')
  read(@Param('token') token: string) { return this.tracking.read(token); }

  @Post('bookings/:id/location')
  @HttpCode(200)
  @UseGuards(SessionGuard, RolesGuard)
  @Roles('technician')
  location(@CurrentSession() session: SessionContext, @Param('id') id: string,
    @Body({ schema: LocationInput }) body: z.infer<typeof LocationInput>) {
    return this.tracking.setLocation(session.businessId, session.userId, id, body);
  }

  @Delete('bookings/:id/location')
  @UseGuards(SessionGuard, RolesGuard)
  @Roles('technician')
  clear(@CurrentSession() session: SessionContext, @Param('id') id: string) {
    return this.tracking.setLocation(session.businessId, session.userId, id, null);
  }
}
