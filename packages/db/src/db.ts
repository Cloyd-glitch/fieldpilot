import { drizzle } from 'drizzle-orm/node-postgres';
import { sql } from 'drizzle-orm';
import pg from 'pg';

export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
export const db = drizzle(pool);
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Every query on tenant data goes through this function. */
export function withTenant<T>(businessId: string, work: (tx: Tx) => Promise<T>) {
  return db.transaction(async (tx) => {
    // true = the setting ends with this transaction
    await tx.execute(sql`select set_config('app.business_id', ${businessId}, true)`);
    return work(tx);
  });
}
