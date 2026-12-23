import { Module } from '@nestjs/common';
import { BookingsModule } from '../bookings/bookings.module.js';
import { ApiKeyGuard } from './api-key.guard.js';
import { ApiKeysService } from './api-keys.service.js';
import { OutgoingWebhooks } from './outgoing-webhooks.js';
import { ApiKeysController, PublicBookingsController } from './public-api.controller.js';

@Module({
  imports: [BookingsModule],
  controllers: [ApiKeysController, PublicBookingsController],
  providers: [ApiKeysService, ApiKeyGuard, OutgoingWebhooks],
})
export class PublicApiModule {}
