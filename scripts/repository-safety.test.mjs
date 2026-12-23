import test from 'node:test';
import assert from 'node:assert/strict';
import { hasCredential, sensitivePath } from './repository-safety.mjs';

test('flags local secrets and database backups while allowing the example', () => {
  for (const path of ['.env', 'apps/api/.env.local', 'backup.dump', 'certs/private.key']) {
    assert.equal(sensitivePath(path), true);
  }
  assert.equal(sensitivePath('.env.example'), false);
  assert.equal(sensitivePath('src/index.ts'), false);
});

test('recognizes credential formats without flagging ordinary examples', () => {
  assert.equal(hasCredential('gh' + 'p_' + 'a'.repeat(36)), true);
  assert.equal(hasCredential('sk_' + 'live_' + 'a'.repeat(24)), true);
  assert.equal(hasCredential('DATABASE_URL=postgres://localhost/fieldpilot'), false);
});
