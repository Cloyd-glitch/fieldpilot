import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { Request } from 'express';
import { and, eq, gt } from 'drizzle-orm';
import { businesses, db, memberships, sessions, users } from '@fieldpilot/db';
import { getAllowedOrigins, SESSION_COOKIE_NAME } from '../env.js';
import type { SessionContext } from './session.types.js';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function parseCookieValue(cookieHeader: string | undefined, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex === -1) continue;
    const key = part.slice(0, eqIndex).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(eqIndex + 1).trim());
    }
  }
  return undefined;
}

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
      rawToken = parseCookieValue(req.headers.cookie, SESSION_COOKIE_NAME);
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
    const rows = await db
      .select({
        sessionId: sessions.id,
        businessId: sessions.businessId,
        userId: sessions.userId,
        role: memberships.role,
        email: users.email,
        businessName: businesses.name,
        timezone: businesses.timezone,
      })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .innerJoin(businesses, eq(businesses.id, sessions.businessId))
      .innerJoin(
        memberships,
        and(
          eq(memberships.businessId, sessions.businessId),
          eq(memberships.userId, sessions.userId),
        ),
      )
      .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, new Date())))
      .limit(1);

    const row = rows[0];
    if (!row) {
      throw new UnauthorizedException('Invalid or expired session');
    }

    req.session = {
      sessionId: row.sessionId,
      businessId: row.businessId,
      userId: row.userId,
      role: row.role,
      email: row.email,
      businessName: row.businessName,
      timezone: row.timezone,
      authMethod,
    };
    return true;
  }
}
