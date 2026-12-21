import { Global, Module } from '@nestjs/common';
import { LiveGateway } from './live.gateway.js';
import { TrackingController } from './tracking.controller.js';
import { TrackingService } from './tracking.service.js';

@Global()
@Module({
  controllers: [TrackingController],
  providers: [LiveGateway, TrackingService],
  exports: [LiveGateway, TrackingService],
})
export class LiveModule {}
