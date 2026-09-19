import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Redis } from 'ioredis';
import type { Request } from 'express';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator.js';
import { REDIS_CLIENT } from '../../modules/redis/redis.constants.js';

export interface SessionUser {
  userId: string;
  username: string;
  role: string;
}

// 给 Express 的 Request 类型扩展一个 user 字段
declare module 'express' {
  interface Request {
    user?: SessionUser;
  }
}

// 运行时校验 Redis 里取出来的会话形状，防止脏数据直接挂到 req.user 上
function isSessionUser(value: unknown): value is SessionUser {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as SessionUser).userId === 'string' &&
    typeof (value as SessionUser).username === 'string' &&
    typeof (value as SessionUser).role === 'string'
  );
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const req = context.switchToHttp().getRequest<Request>();
    const token = this.extractToken(req);
    if (!token) {
      throw new UnauthorizedException('未登录');
    }

    // 查 Redis 会话：查不到 = 已过期 / 已登出 / 被新登录挤掉
    const raw = await this.redis.get(`sess:${token}`);
    if (!raw) {
      throw new UnauthorizedException('登录已过期，请重新登录');
    }

    let session: unknown;
    try {
      session = JSON.parse(raw);
    } catch {
      throw new UnauthorizedException('登录已过期，请重新登录');
    }
    if (!isSessionUser(session)) {
      throw new UnauthorizedException('登录已过期，请重新登录');
    }

    // 挂到 req 上，后续 controller 直接 req.user 取用
    req.user = session;
    return true;
  }

  private extractToken(req: Request): string | undefined {
    const [scheme, value] = (req.headers.authorization ?? '').split(' ');
    if (scheme === 'Bearer' && value) {
      return value;
    }
    return undefined;
  }
}
