import { Body, Controller, Get, HttpCode, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { CreateBooking, UpdateBooking, UpdateBookingStatus } from '@fieldpilot/shared';
import type { z } from 'zod';
import { CurrentSession, Roles } from '../auth/auth.decorators.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { SessionGuard } from '../auth/session.guard.js';
import type { SessionContext } from '../auth/session.types.js';
import { BookingsService } from './bookings.service.js';

@Controller('bookings')
@UseGuards(SessionGuard, RolesGuard)
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Get()
  @Roles('owner', 'dispatcher', 'technician')
  list(@CurrentSession() session: SessionContext) {
    return this.bookingsService.list(session.businessId, session.userId, session.role);
  }

  @Get(':id')
  @Roles('owner', 'dispatcher', 'technician')
  getById(@CurrentSession() session: SessionContext, @Param('id') id: string) {
    return this.bookingsService.getById(
      session.businessId,
      session.userId,
      session.role,
      id,
    );
  }

  @Post()
  @Roles('owner', 'dispatcher')
  create(
    @CurrentSession() session: SessionContext,
    @Body({ schema: CreateBooking }) body: z.infer<typeof CreateBooking>,
  ) {
    // businessId comes from the session, never from the body (R2)
    return this.bookingsService.create(session.businessId, body);
  }

  @Patch(':id')
  @Roles('owner', 'dispatcher')
  update(
    @CurrentSession() session: SessionContext,
    @Param('id') id: string,
    @Body({ schema: UpdateBooking }) body: z.infer<typeof UpdateBooking>,
  ) {
    return this.bookingsService.update(session.businessId, id, body);
  }

  @Post(':id/status')
  @HttpCode(200)
  @Roles('owner', 'dispatcher', 'technician')
  updateStatus(
    @CurrentSession() session: SessionContext,
    @Param('id') id: string,
    @Body({ schema: UpdateBookingStatus }) body: z.infer<typeof UpdateBookingStatus>,
  ) {
    return this.bookingsService.updateStatus(
      session.businessId,
      session.userId,
      session.role,
      id,
      body.status,
    );
  }
}
