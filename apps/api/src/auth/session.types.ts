import type { Role } from '@fieldpilot/shared';

export interface SessionContext {
  sessionId: string;
  businessId: string;
  userId: string;
  role: Role;
  email: string;
  businessName: string;
  timezone: string;
  authMethod: 'cookie' | 'bearer';
}
