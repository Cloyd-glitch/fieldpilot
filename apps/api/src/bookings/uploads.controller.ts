import { Controller, Get, Param, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { CurrentSession, Roles } from '../auth/auth.decorators.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { SessionGuard } from '../auth/session.guard.js';
import type { SessionContext } from '../auth/session.types.js';
import { BookingsService } from './bookings.service.js';

@Controller('uploads')
@UseGuards(SessionGuard, RolesGuard)
export class UploadsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Get(':id')
  @Roles('owner', 'dispatcher', 'technician')
  async serveAttachment(
    @CurrentSession() session: SessionContext,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    const { buffer, mimeType } = await this.bookingsService.getAttachmentFile(
      session.businessId,
      session.userId,
      session.role,
      id,
    );
    res.setHeader('Content-Type', mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(buffer);
  }
}
