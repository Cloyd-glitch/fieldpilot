import { Module } from '@nestjs/common';
import { BookingsController } from './bookings.controller.js';
import { BookingsService } from './bookings.service.js';
import { UploadsController } from './uploads.controller.js';

@Module({
  controllers: [BookingsController, UploadsController],
  providers: [BookingsService],
  exports: [BookingsService],
})
export class BookingsModule {}
