import {
  CallHandler,
  ExecutionContext,
  HttpStatus,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { Response } from 'express';
import type { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

interface SuccessResponse<T> {
  code: number;
  message: string;
  data: T;
}

@Injectable()
export class TransformInterceptor<T>
  implements NestInterceptor<T, SuccessResponse<T>>
{
  intercept(
    context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<SuccessResponse<T>> {
    const response = context.switchToHttp().getResponse<Response>();
    // 统一成功状态码为 200（NestJS 默认 POST 成功是 201）
    // 异常由全局异常过滤器处理、不会进入拦截器，4xx/5xx 不受影响
    response.status(HttpStatus.OK);

    return next.handle().pipe(
      map((data) => ({
        code: response.statusCode,
        message: 'success',
        data: (data ?? null) as T,
      })),
    );
  }
}