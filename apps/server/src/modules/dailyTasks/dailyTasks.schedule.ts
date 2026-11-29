import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { DatabaseService } from '../database/database.service.js';

@Injectable()
export class DailyTasksScheduleService {
  // Logger 是 NestJS 内置日志工具，比 console.log 更规范
  private readonly logger = new Logger(DailyTasksScheduleService.name);

  constructor(private readonly db: DatabaseService) {}

  /**
   * 每天 00:00 执行：把昨天及以前仍"进行中"的任务标记为"失败"
   * CronExpression.EVERY_DAY_AT_MIDNIGHT 等价于 cron 表达式 '0 0 * * *'
   */
  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async failOverdueTasks(): Promise<void> {
    // task_date < CURRENT_DATE：严格小于今天，确保今天的任务不会被误判
    // completed_status = 'processing'：只更新仍在进行中的，已完成的不受影响
    const result = await this.db.query(
      `UPDATE daily_tasks
       SET completed_status = 'uncompleted'
       WHERE task_date < CURRENT_DATE
         AND completed_status = 'processing'`,
    );
    // result.rowCount 是本次 UPDATE 影响的行数
    this.logger.log(`本次标记逾期任务 ${result.rowCount} 条`);
  }
}
