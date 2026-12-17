import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

for (const candidate of [
  resolve(process.cwd(), '.env'),
  resolve(process.cwd(), '../../.env'),
]) {
  if (existsSync(candidate)) {
    process.loadEnvFile(candidate);
    break;
  }
}

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is not set');
}

export const SESSION_COOKIE_NAME = 'fp_session';
export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export function getAllowedOrigins(): string[] {
  const fromEnv = (process.env.WEB_ORIGIN ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return Array.from(new Set(['http://localhost:3000', 'http://localhost:3001', ...fromEnv]));
}
