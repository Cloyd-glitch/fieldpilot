import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import * as argon2 from 'argon2';
import { and, eq } from 'drizzle-orm';
import { businesses, db, memberships, sessions, users } from '@fieldpilot/db';
import type { LoginInput, SignupInput } from '@fieldpilot/shared';
import { getPgErrorCode } from '../db/pg-error.util.js';
import { SESSION_TTL_MS } from '../env.js';
import { hashToken } from './session.guard.js';

@Injectable()
export class AuthService {
  async signup(input: SignupInput) {
    const email = input.email.trim().toLowerCase();
    const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
    const rawToken = randomBytes(32).toString('base64url');
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

    try {
      const created = await db.transaction(async (tx) => {
        const [business] = await tx
          .insert(businesses)
          .values({
            name: input.businessName,
            timezone: input.timezone,
          })
          .returning();

        const [user] = await tx
          .insert(users)
          .values({ email, passwordHash })
          .returning({ id: users.id, email: users.email });

        await tx.insert(memberships).values({
          businessId: business.id,
          userId: user.id,
          role: 'owner',
        });

        await tx.insert(sessions).values({
          businessId: business.id,
          userId: user.id,
          tokenHash,
          expiresAt,
        });

        return { user, business, role: 'owner' as const };
      });

      return { ...created, token: rawToken };
    } catch (error) {
      if (getPgErrorCode(error) === '23505') {
        throw new ConflictException('An account with this email already exists');
      }
      throw error;
    }
  }

  async login(input: LoginInput) {
    const email = input.email.trim().toLowerCase();
    const [user] = await db
      .select({
        id: users.id,
        email: users.email,
        passwordHash: users.passwordHash,
      })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const passwordMatches = await argon2.verify(user.passwordHash, input.password);
    if (!passwordMatches) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const membershipQuery = input.businessId
      ? and(eq(memberships.userId, user.id), eq(memberships.businessId, input.businessId))
      : eq(memberships.userId, user.id);

    const rows = await db
      .select({
        role: memberships.role,
        businessId: businesses.id,
        businessName: businesses.name,
        timezone: businesses.timezone,
      })
      .from(memberships)
      .innerJoin(businesses, eq(businesses.id, memberships.businessId))
      .where(membershipQuery)
      .limit(1);

    const membership = rows[0];
    if (!membership) {
      throw new UnauthorizedException('No active business membership');
    }

    const rawToken = randomBytes(32).toString('base64url');
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

    await db.insert(sessions).values({
      businessId: membership.businessId,
      userId: user.id,
      tokenHash,
      expiresAt,
    });

    return {
      user: { id: user.id, email: user.email },
      business: {
        id: membership.businessId,
        name: membership.businessName,
        timezone: membership.timezone,
      },
      role: membership.role,
      token: rawToken,
    };
  }

  async logout(sessionId: string): Promise<void> {
    await db.delete(sessions).where(eq(sessions.id, sessionId));
  }
}
