import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator.js';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const req = context.switchToHttp().getRequest<Request>();
    const token = this.extractToken(req);

    // TODO: 换成真实校验（验 JWT 签名 / 查 session），现在只判断有没有带 token
    if (!token) {
      throw new UnauthorizedException('未登录');
    }

    return true;
  }

  private extractToken(req: Request): string | undefined {
    const [scheme, value] = (req.headers.authorization ?? '').split(' ');
    if (scheme === 'Bearer' && value) {
      return value;
    }

    const cookie = (req.headers.cookie ?? '')
      .split(';')
      .map((item) => item.trim())
      .find((item) => item.startsWith('token='));

    return cookie?.slice('token='.length);
  }
}
