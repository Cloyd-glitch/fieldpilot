import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  CreateBooking,
  UpdateBooking,
  UpdateBookingStatus,
  UploadSignatureInput,
} from '@fieldpilot/shared';
import type { z } from 'zod';
import { CurrentSession, Roles } from '../auth/auth.decorators.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { SessionGuard } from '../auth/session.guard.js';
import type { SessionContext } from '../auth/session.types.js';
import { BookingsService } from './bookings.service.js';
import { MAX_PHOTO_BYTES } from './uploads.util.js';
import { LiveGateway } from '../live/live.gateway.js';

@Controller('bookings')
@UseGuards(SessionGuard, RolesGuard)
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService, private readonly live: LiveGateway) {}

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
  async create(
    @CurrentSession() session: SessionContext,
    @Body({ schema: CreateBooking }) body: z.infer<typeof CreateBooking>,
  ) {
    // businessId comes from the session, never from the body (R2)
    const job = await this.bookingsService.create(session.businessId, body);
    await this.live.notify(job);
    return job;
  }

  @Patch(':id')
  @Roles('owner', 'dispatcher')
  async update(
    @CurrentSession() session: SessionContext,
    @Param('id') id: string,
    @Body({ schema: UpdateBooking }) body: z.infer<typeof UpdateBooking>,
  ) {
    const previous = await this.bookingsService.getById(session.businessId, session.userId, session.role, id);
    const job = await this.bookingsService.update(session.businessId, id, body);
    await this.live.notify(previous);
    if (previous.technicianId !== job.technicianId) await this.live.notify(job);
    return job;
  }

  @Post(':id/status')
  @HttpCode(200)
  @Roles('owner', 'dispatcher', 'technician')
  async updateStatus(
    @CurrentSession() session: SessionContext,
    @Param('id') id: string,
    @Body({ schema: UpdateBookingStatus }) body: z.infer<typeof UpdateBookingStatus>,
  ) {
    const job = await this.bookingsService.updateStatus(
      session.businessId,
      session.userId,
      session.role,
      id,
      body.status,
      body.mutationId,
      body.baseVersion,
    );
    await this.live.notify(job);
    return job;
  }

  @Post(':id/photos')
  @HttpCode(200)
  @Roles('owner', 'dispatcher', 'technician')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_PHOTO_BYTES + 1 },
    }),
  )
  uploadPhoto(
    @CurrentSession() session: SessionContext,
    @Param('id') id: string,
    @Body('mutationId') mutationId: string,
    @UploadedFile() file: { buffer?: Buffer } | undefined,
  ) {
    return this.bookingsService.uploadPhoto(
      session.businessId,
      session.userId,
      session.role,
      id,
      mutationId,
      file?.buffer,
    );
  }

  @Post(':id/signatures')
  @HttpCode(200)
  @Roles('owner', 'dispatcher', 'technician')
  uploadSignature(
    @CurrentSession() session: SessionContext,
    @Param('id') id: string,
    @Body({ schema: UploadSignatureInput }) body: z.infer<typeof UploadSignatureInput>,
  ) {
    return this.bookingsService.uploadSignature(
      session.businessId,
      session.userId,
      session.role,
      id,
      body,
    );
  }
}
