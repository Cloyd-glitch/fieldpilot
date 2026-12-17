import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { CreateStaffInput } from '@fieldpilot/shared';
import type { z } from 'zod';
import { CurrentSession, Roles } from '../auth/auth.decorators.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { SessionGuard } from '../auth/session.guard.js';
import type { SessionContext } from '../auth/session.types.js';
import { StaffService } from './staff.service.js';

@Controller('staff')
@UseGuards(SessionGuard, RolesGuard)
export class StaffController {
  constructor(private readonly staffService: StaffService) {}

  @Get()
  @Roles('owner', 'dispatcher')
  list(@CurrentSession() session: SessionContext) {
    return this.staffService.list(session.businessId);
  }

  @Post()
  @Roles('owner')
  create(
    @CurrentSession() session: SessionContext,
    @Body({ schema: CreateStaffInput }) body: z.infer<typeof CreateStaffInput>,
  ) {
    return this.staffService.create(session.businessId, body);
  }
}
