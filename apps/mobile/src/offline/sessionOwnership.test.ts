import { describe, expect, it } from 'vitest';
import type { MobileSession } from '../api';
import { canResumeSession } from './sessionOwnership';

const saved: MobileSession = {
  token: 'expired',
  user: { id: 'user-a', email: 'a@example.test' },
  business: { id: 'business-a', name: 'CoolAir', timezone: 'Asia/Manila' },
  role: 'technician',
};

describe('offline session ownership', () => {
  it('allows a refreshed token for the same user and business', () => {
    expect(canResumeSession(saved, { ...saved, token: 'fresh' })).toBe(true);
  });

  it('rejects a different user or business', () => {
    expect(canResumeSession(saved, { ...saved, user: { ...saved.user, id: 'user-b' } })).toBe(false);
    expect(canResumeSession(saved, { ...saved, business: { ...saved.business, id: 'business-b' } })).toBe(false);
  });
});
