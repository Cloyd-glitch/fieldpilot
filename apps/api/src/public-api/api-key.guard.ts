import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { ApiKeysService } from './api-keys.service.js';

export type KeyRequest = Request & { apiBusinessId?: string };

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(private readonly keys: ApiKeysService) {}
  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<KeyRequest>();
    const header = req.headers.authorization;
    const result = header?.startsWith('Bearer ') ? await this.keys.authenticate(header.slice(7).trim()) : null;
    if (!result) throw new UnauthorizedException('Invalid or revoked API key');
    if (result.limited) throw new HttpException('API key rate limit reached', HttpStatus.TOO_MANY_REQUESTS);
    req.apiBusinessId = result.businessId;
    return true;
  }
}
