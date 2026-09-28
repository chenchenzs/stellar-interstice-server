import { Module } from '@nestjs/common';
import { DailyTasksController } from './dailyTasks.controller.js';
import { DailyTasksService } from './dailyTasks.service.js';
import { DailyTasksScheduleService } from './dailyTasks.schedule.js';

@Module({
  // 控制器：处理 HTTP 请求
  controllers: [DailyTasksController],
  // 提供者：被 NestJS 容器管理的服务，会被注入到需要它们的地方
  // 定时任务必须注册到 providers，@Cron 装饰器才会生效
  providers: [DailyTasksService, DailyTasksScheduleService],
})
export class DailyTasksModule {}
