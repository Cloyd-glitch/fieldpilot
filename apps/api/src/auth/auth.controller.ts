import {
  Body,
  Controller,
  Get,
  Headers,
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
  res.setHeader('Cache-Control', 'no-store');
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_TTL_MS,
  });
}

function sessionResponse<T extends { token: string }>(result: T, client?: string) {
  if (client === 'mobile') return result;
  const { token: _token, ...session } = result;
  return session;
}

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('signup')
  async signup(
    @Body({ schema: SignupInput }) body: z.infer<typeof SignupInput>,
    @Headers('x-fieldpilot-client') client: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.signup(body);
    setSessionCookie(res, result.token);
    return sessionResponse(result, client);
  }

  @Post('login')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async login(
    @Body({ schema: LoginInput }) body: z.infer<typeof LoginInput>,
    @Headers('x-fieldpilot-client') client: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.login(body);
    setSessionCookie(res, result.token);
    return sessionResponse(result, client);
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
