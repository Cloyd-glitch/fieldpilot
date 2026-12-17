import { SetMetadata, createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Role } from '@fieldpilot/shared';
import type { Request } from 'express';
import type { SessionContext } from './session.types.js';

export const ROLES_KEY = 'fieldpilot_roles';
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

export const CurrentSession = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): SessionContext => {
    const req = ctx.switchToHttp().getRequest<Request & { session?: SessionContext }>();
    if (!req.session) {
      throw new Error('CurrentSession used without SessionGuard');
    }
    return req.session;
  },
);
