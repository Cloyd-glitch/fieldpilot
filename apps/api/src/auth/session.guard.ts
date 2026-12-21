import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { Request } from 'express';
import { getAllowedOrigins, SESSION_COOKIE_NAME } from '../env.js';
import type { SessionContext } from './session.types.js';
import { findActiveSession, readSessionCookie } from './session-lookup.js';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function hashToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}

@Injectable()
export class SessionGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request & { session?: SessionContext }>();
    const authHeader = req.headers.authorization;
    let rawToken: string | undefined;
    let authMethod: 'cookie' | 'bearer' = 'cookie';

    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      rawToken = authHeader.slice('Bearer '.length).trim();
      authMethod = 'bearer';
    } else {
      rawToken = readSessionCookie(req.headers.cookie, SESSION_COOKIE_NAME);
      authMethod = 'cookie';
    }

    if (!rawToken) {
      throw new UnauthorizedException('Authentication required');
    }

    if (authMethod === 'cookie' && STATE_CHANGING_METHODS.has(req.method.toUpperCase())) {
      const originHeader = req.headers.origin;
      if (!originHeader || !getAllowedOrigins().includes(originHeader)) {
        throw new ForbiddenException('Invalid request origin');
      }
    }

    const tokenHash = hashToken(rawToken);
    const row = await findActiveSession({ tokenHash }, authMethod);
    if (!row) {
      throw new UnauthorizedException('Invalid or expired session');
    }

    req.session = row;
    return true;
  }
}
