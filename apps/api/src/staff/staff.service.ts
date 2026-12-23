import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { eq } from 'drizzle-orm';
import { businesses, db, memberships, plans, users } from '@fieldpilot/db';
import { and, count } from 'drizzle-orm';
import type { CreateStaffInput } from '@fieldpilot/shared';
import { getPgErrorCode } from '../db/pg-error.util.js';

@Injectable()
export class StaffService {
  list(businessId: string) {
    return db
      .select({
        userId: users.id,
        email: users.email,
        role: memberships.role,
      })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(eq(memberships.businessId, businessId));
  }

  async create(businessId: string, input: CreateStaffInput) {
    const email = input.email.trim().toLowerCase();
    const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });

    try {
      return await db.transaction(async (tx) => {
        // Serialize additions for this business so simultaneous requests cannot exceed the limit.
        const [business] = await tx.select({ planId: businesses.planId }).from(businesses)
          .where(eq(businesses.id, businessId)).for('update');
        if (!business) throw new NotFoundException('Business not found');
        if (input.role === 'technician') {
          const [plan] = await tx.select().from(plans).where(eq(plans.id, business.planId));
          const [usage] = await tx.select({ count: count() }).from(memberships)
            .where(and(eq(memberships.businessId, businessId), eq(memberships.role, 'technician')));
          if (!plan || usage.count >= plan.technicianLimit) {
            throw new ConflictException('Technician limit reached for this plan');
          }
        }
        const [user] = await tx
          .insert(users)
          .values({ email, passwordHash })
          .returning({ id: users.id, email: users.email });

        await tx.insert(memberships).values({
          businessId,
          userId: user.id,
          role: input.role,
        });

        return { userId: user.id, email: user.email, role: input.role };
      });
    } catch (error) {
      if (getPgErrorCode(error) === '23505') {
        throw new ConflictException('An account with this email already exists');
      }
      throw error;
    }
  }
}
