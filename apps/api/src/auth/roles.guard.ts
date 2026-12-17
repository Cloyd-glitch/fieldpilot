import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Role } from '@fieldpilot/shared';
import type { Request } from 'express';
import { ROLES_KEY } from './auth.decorators.js';
import type { SessionContext } from './session.types.js';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const req = context.switchToHttp().getRequest<Request & { session?: SessionContext }>();
    if (!req.session || !requiredRoles.includes(req.session.role)) {
      throw new ForbiddenException('Insufficient permissions');
    }
    return true;
  }
}
