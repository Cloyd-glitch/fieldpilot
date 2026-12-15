import { existsSync } from 'node:fs';
import { defineConfig } from 'drizzle-kit';

// Local runs read the root .env; CI sets the variables itself.
if (existsSync('../../.env')) process.loadEnvFile('../../.env');

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/schema.ts',
  out: './drizzle',
  dbCredentials: { url: process.env.DATABASE_URL_OWNER! },
});
