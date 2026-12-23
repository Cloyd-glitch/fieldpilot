import { Module } from '@nestjs/common';
import { FinanceController } from './finance.controller.js';
import { FinanceService } from './finance.service.js';
import { PaymentService } from './payment.service.js';
import { WebhookController } from './webhook.controller.js';
import { ExportsController } from './exports.controller.js';

@Module({
  controllers: [FinanceController, WebhookController, ExportsController],
  providers: [FinanceService, PaymentService],
  exports: [FinanceService],
})
export class FinanceModule {}
