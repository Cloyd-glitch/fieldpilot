import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { z } from 'zod';
import { CurrentSession, Roles } from '../auth/auth.decorators.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { SessionGuard } from '../auth/session.guard.js';
import type { SessionContext } from '../auth/session.types.js';
import { AiService } from './ai.service.js';

const ExtractInput = z.object({ message: z.string().trim().min(1).max(2000) }).strict();

@Controller('ai')
@UseGuards(SessionGuard, RolesGuard, ThrottlerGuard)
export class AiController {
  constructor(private readonly ai: AiService) {}

  @Post('extract')
  @Roles('owner', 'dispatcher')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  extract(@CurrentSession() session: SessionContext,
    @Body({ schema: ExtractInput }) body: z.infer<typeof ExtractInput>) {
    return this.ai.extract(session.businessId, session.timezone, body.message);
  }
}
