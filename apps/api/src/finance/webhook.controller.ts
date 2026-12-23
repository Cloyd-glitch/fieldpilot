import { Controller, Headers, HttpCode, Post, Req } from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { PaymentService } from './payment.service.js';

@Controller('webhooks/stripe')
export class WebhookController {
  constructor(private readonly payments: PaymentService) {}
  @Post()
  @HttpCode(200)
  receive(@Req() request: RawBodyRequest<Request>, @Headers('stripe-signature') signature?: string) {
    return this.payments.webhook(request.rawBody, signature);
  }
}
