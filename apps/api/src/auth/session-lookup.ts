import { and, eq, gt } from 'drizzle-orm';
import { businesses, db, memberships, sessions, users } from '@fieldpilot/db';
import type { SessionContext } from './session.types.js';

export async function findActiveSession(
  key: { tokenHash: string } | { sessionId: string },
  authMethod: SessionContext['authMethod'],
): Promise<SessionContext | null> {
  const [row] = await db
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
    .innerJoin(memberships, and(
      eq(memberships.businessId, sessions.businessId),
      eq(memberships.userId, sessions.userId),
    ))
    .where(and(
      'tokenHash' in key ? eq(sessions.tokenHash, key.tokenHash) : eq(sessions.id, key.sessionId),
      gt(sessions.expiresAt, new Date()),
    ))
    .limit(1);
  return row ? { ...row, authMethod } : null;
}

export function readSessionCookie(header: string | undefined, name: string): string | undefined {
  for (const part of (header ?? '').split(';')) {
    const index = part.indexOf('=');
    if (index < 0 || part.slice(0, index).trim() !== name) continue;
    try {
      return decodeURIComponent(part.slice(index + 1).trim());
    } catch {
      return undefined;
    }
  }
  return undefined;
}
