import { afterAll, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { db, pool } from './db.js';

afterAll(() => pool.end());

it('the app role cannot bypass row level security', async () => {
  const { rows } = await db.execute(sql`
    select rolsuper, rolbypassrls from pg_roles where rolname = current_user`);
  expect(rows[0]).toEqual({ rolsuper: false, rolbypassrls: false });
});

it('every tenant table has forced row level security', async () => {
  // memberships and sessions are read at login, before the business is known
  const { rows } = await db.execute(sql`
    select c.relname from pg_class c
      join pg_attribute a on a.attrelid = c.oid and a.attname = 'business_id'
    where c.relkind = 'r' and c.relnamespace = 'public'::regnamespace
      and c.relname not in ('memberships', 'sessions')
      and not (c.relrowsecurity and c.relforcerowsecurity)`);
  expect(rows).toEqual([]);
});
