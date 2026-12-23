import { BadRequestException, Body, Controller, Get, HttpCode, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { CreateFinanceDocument } from '@fieldpilot/shared';
import { z } from 'zod';
import { CurrentSession, Roles } from '../auth/auth.decorators.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { SessionGuard } from '../auth/session.guard.js';
import type { SessionContext } from '../auth/session.types.js';
import { FinanceService } from './finance.service.js';
import { PaymentService } from './payment.service.js';

const Transition = z.object({ status: z.enum(['sent', 'void', 'paid']) });

@Controller('finance')
@UseGuards(SessionGuard, RolesGuard)
@Roles('owner', 'dispatcher')
export class FinanceController {
  constructor(private readonly finance: FinanceService, private readonly payments: PaymentService) {}

  @Get()
  list(@CurrentSession() session: SessionContext) { return this.finance.list(session.businessId); }

  @Post()
  create(@CurrentSession() session: SessionContext, @Body({ schema: CreateFinanceDocument }) body: CreateFinanceDocument) {
    return this.finance.create(session.businessId, body);
  }

  @Patch(':id')
  transition(@CurrentSession() session: SessionContext, @Param('id') id: string,
    @Body({ schema: Transition }) body: z.infer<typeof Transition>) {
    return this.finance.transition(session.businessId, id, body.status);
  }

  @Post(':id/test-payment')
  @HttpCode(200)
  async testPayment(@CurrentSession() session: SessionContext, @Param('id') id: string) {
    return this.finance.attachIntent(session.businessId, id, (amount) =>
      this.payments.createIntent(session.businessId, id, amount));
  }
}
