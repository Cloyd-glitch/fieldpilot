import type { MobileSession } from '../api';

/** A saved queue may only be resumed by its original user and business. */
export function canResumeSession(saved: MobileSession, incoming: MobileSession): boolean {
  return saved.user.id === incoming.user.id && saved.business.id === incoming.business.id;
}
