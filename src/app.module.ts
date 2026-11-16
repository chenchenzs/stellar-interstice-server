import { Module, NestModule, MiddlewareConsumer } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { UploadModule } from './modules/upload/upload.module.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { UsersModule } from './modules/users/users.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { LoggerMiddleware } from './common/middleware/logger.middleware.js';
import { AllExceptionsFilter } from './common/filters/exceptions.filter.js';
import { AuthGuard } from './common/guards/auth.guard.js';
import { DatabaseModule } from './modules/database/database.module.js';
import { RedisModule } from './modules/redis/redis.module.js';
import { TransformInterceptor } from './common/interceptors/transform.interceptor.js';
import { AdminModule } from './modules/admin/admin.module.js';
import { ThemesModule } from './modules/themes/themes.module.js';
import { DailyTasksModule } from './modules/dailyTasks/dailyTasks.module.js';
import { ChatModule } from './modules/chat/chat.module.js';
import { EchoesModule } from './modules/echoes/echoes.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    DatabaseModule,
    RedisModule,
    UsersModule,
    AuthModule,
    AdminModule,
    ScheduleModule.forRoot(),
    UploadModule,
    ThemesModule,
    DailyTasksModule,
    ChatModule,
    EchoesModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_FILTER,
      useClass: AllExceptionsFilter,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: TransformInterceptor,
    },
    {
      provide: APP_GUARD,
      useClass: AuthGuard,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(LoggerMiddleware)
      .exclude('health')          // 可选：排除健康检查
      .forRoutes('{*splat}');     // Express 5 的通配写法
  }
}