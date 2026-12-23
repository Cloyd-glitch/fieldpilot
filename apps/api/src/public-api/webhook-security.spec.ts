import { describe, expect, it } from 'vitest';
import { isPublicAddress, signWebhook, resolveDestination } from './webhook-security.js';

describe('outgoing webhook security', () => {
  it('blocks local, private, link-local and mapped addresses', async () => {
    for (const address of ['127.0.0.1', '10.0.0.1', '172.16.0.1', '192.168.1.1',
      '169.254.169.254', '::1', '::ffff:127.0.0.1', 'fc00::1', '2001:db8::1']) {
      expect(isPublicAddress(address)).toBe(false);
    }
    expect(isPublicAddress('8.8.8.8')).toBe(true);
    await expect(resolveDestination('https://127.0.0.1/hook')).rejects.toThrow();
    await expect(resolveDestination('https://169.254.169.254/hook')).rejects.toThrow();
  });
  it('signs the exact body and timestamp', () => {
    expect(signWebhook('a', 'secret', 100)).not.toBe(signWebhook('b', 'secret', 100));
    expect(signWebhook('a', 'secret', 100)).not.toBe(signWebhook('a', 'secret', 101));
  });
});
