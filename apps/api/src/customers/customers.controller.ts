import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { CreateCustomer } from '@fieldpilot/shared';
import type { z } from 'zod';
import { CurrentSession, Roles } from '../auth/auth.decorators.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { SessionGuard } from '../auth/session.guard.js';
import type { SessionContext } from '../auth/session.types.js';
import { CustomersService } from './customers.service.js';

@Controller('customers')
@UseGuards(SessionGuard, RolesGuard)
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  @Get()
  @Roles('owner', 'dispatcher')
  list(@CurrentSession() session: SessionContext) {
    return this.customersService.list(session.businessId);
  }

  @Post()
  @Roles('owner', 'dispatcher')
  create(
    @CurrentSession() session: SessionContext,
    @Body({ schema: CreateCustomer }) body: z.infer<typeof CreateCustomer>,
  ) {
    return this.customersService.create(session.businessId, body);
  }
}
