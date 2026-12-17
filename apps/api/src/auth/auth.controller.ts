import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Response } from 'express';
import { LoginInput, SignupInput } from '@fieldpilot/shared';
import type { z } from 'zod';
import { SESSION_COOKIE_NAME, SESSION_TTL_MS } from '../env.js';
import { CurrentSession } from './auth.decorators.js';
import { AuthService } from './auth.service.js';
import { SessionGuard } from './session.guard.js';
import type { SessionContext } from './session.types.js';

function setSessionCookie(res: Response, token: string): void {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_TTL_MS,
  });
}

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('signup')
  async signup(
    @Body({ schema: SignupInput }) body: z.infer<typeof SignupInput>,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.signup(body);
    setSessionCookie(res, result.token);
    return result;
  }

  @Post('login')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async login(
    @Body({ schema: LoginInput }) body: z.infer<typeof LoginInput>,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.login(body);
    setSessionCookie(res, result.token);
    return result;
  }

  @Post('logout')
  @HttpCode(200)
  @UseGuards(SessionGuard)
  async logout(
    @CurrentSession() session: SessionContext,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.authService.logout(session.sessionId);
    res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    return { ok: true };
  }

  @Get('me')
  @UseGuards(SessionGuard)
  me(@CurrentSession() session: SessionContext) {
    return {
      user: { id: session.userId, email: session.email },
      business: {
        id: session.businessId,
        name: session.businessName,
        timezone: session.timezone,
      },
      role: session.role,
    };
  }
}
