import { Injectable } from '@nestjs/common';
import { asc } from 'drizzle-orm';
import { customers, withTenant } from '@fieldpilot/db';
import type { CreateCustomer } from '@fieldpilot/shared';

@Injectable()
export class CustomersService {
  list(businessId: string) {
    return withTenant(businessId, (tx) =>
      tx.select().from(customers).orderBy(asc(customers.name)),
    );
  }

  async create(businessId: string, input: CreateCustomer) {
    const [customer] = await withTenant(businessId, (tx) =>
      tx
        .insert(customers)
        .values({
          businessId,
          name: input.name,
          phone: input.phone ?? null,
          address: input.address ?? null,
        })
        .returning(),
    );
    return customer;
  }
}
