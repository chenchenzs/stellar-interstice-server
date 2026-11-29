import { Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import {
  CreateDailyTasksDto,
  SaveDailyTasksDto,
  UpdateDailyTaskDto,
} from './dailyTasks.dto.js';

// 数据库查询结果的行类型（和 themes.service.ts 的 ThemeRow 写法一致）
// pg 驱动返回的字段名就是数据库的 snake_case 列名
export interface DailyTaskRow {
  id: string;              // BIGSERIAL 主键，pg 会返回成字符串
  user_id: string;
  task_date: string;       // DATE 类型，pg 返回 'YYYY-MM-DD' 字符串
  difficulty: string;
  content: string;
  completed_status: string;
  created_at: Date;        // TIMESTAMPTZ 类型，pg 返回 Date 对象
  updated_at: Date;
}

@Injectable() // 标记为可注入的服务，NestJS 会自动管理它的生命周期
export class DailyTasksService {
  // 构造函数注入 DatabaseService，用于执行 SQL
  constructor(private readonly db: DatabaseService) {}

  // ============ 查询：指定日期的任务列表 ============
  // 必须带 user_id，防止越权看别人的任务（项目铁律）
  async listByDate(userId: string, date: string): Promise<DailyTaskRow[]> {
    const res = await this.db.query<DailyTaskRow>(
      // $1、$2 是参数占位符，pg 会自动转义，防止 SQL 注入
      `SELECT * FROM daily_tasks
       WHERE user_id = $1 AND task_date = $2
       ORDER BY created_at ASC`,
      [userId, date], // 参数按顺序传入
    );
    return res.rows; // 返回查询到的所有行
  }

  // ============ 查询：日期范围内的任务（日历按月渲染用） ============
  async listByRange(
    userId: string,
    startDate: string,
    endDate: string,
  ): Promise<DailyTaskRow[]> {
    const res = await this.db.query<DailyTaskRow>(
      `SELECT * FROM daily_tasks
       WHERE user_id = $1 AND task_date BETWEEN $2 AND $3
       ORDER BY task_date ASC, created_at ASC`,
      [userId, startDate, endDate],
    );
    return res.rows;
  }

  // ============ 新增：单条任务 ============
  async create(userId: string, dto: CreateDailyTasksDto): Promise<DailyTaskRow> {
    const res = await this.db.query<DailyTaskRow>(
      // RETURNING * 表示插入后返回完整的行数据（包括数据库生成的 id、时间戳等）
      `INSERT INTO daily_tasks (user_id, task_date, difficulty, content)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [userId, dto.task_date, dto.difficulty, dto.content],
    );
    return res.rows[0]; // INSERT 只会插入一行，取第一行
  }

  // ============ 更新：单条任务 ============
  async update(
    userId: string,
    id: string,
    dto: UpdateDailyTaskDto,
  ): Promise<DailyTaskRow> {
    // 第一步：先查任务是否存在且属于当前用户
    // WHERE 同时带 id 和 user_id，防止越权修改别人的任务
    const existed = await this.db.query<DailyTaskRow>(
      'SELECT * FROM daily_tasks WHERE id = $1 AND user_id = $2',
      [id, userId],
    );
    if (existed.rowCount === 0) {
      // 不存在 OR 是别人的 → 统一返回 404，不暴露资源是否存在（安全）
      throw new NotFoundException('任务不存在');
    }
    const old = existed.rows[0];

    // 第二步：部分更新——没传的字段保留旧值
    // ?? 是空值合并运算符，左边为 null/undefined 时取右边
    const difficulty = dto.difficulty ?? old.difficulty;
    const content = dto.content ?? old.content;
    const completedStatus = dto.completed_status ?? old.completed_status;

    // 第三步：执行更新
    const res = await this.db.query<DailyTaskRow>(
      `UPDATE daily_tasks
       SET difficulty = $1, content = $2, completed_status = $3, updated_at = NOW()
       WHERE id = $4 AND user_id = $5
       RETURNING *`,
      [difficulty, content, completedStatus, id, userId],
    );
    return res.rows[0];
  }

  // ============ 删除：单条任务 ============
  async remove(userId: string, id: string): Promise<void> {
    const res = await this.db.query(
      'DELETE FROM daily_tasks WHERE id = $1 AND user_id = $2',
      [id, userId],
    );
    if (res.rowCount === 0) {
      throw new NotFoundException('任务不存在');
    }
    // 删除成功不需要返回内容，void 即可
  }

  // ============ 批量保存：差量同步（按 action 分流）============
  // 前端点"确定"时调用，每条数据带 action 字段：
  //   create  → 新增
  //   update  → 修改已有任务
  //   delete  → 删除已有任务
  // 用事务保证原子性：所有操作要么全成功要么全失败
  async saveBatch(
    userId: string,
    dto: SaveDailyTasksDto,
  ): Promise<DailyTaskRow[]> {
    // 从事务连接池获取一个连接，用于手动控制事务
    const client = await this.db.getClient();
    try {
      await client.query('BEGIN'); // 开启事务

      const result: DailyTaskRow[] = [];

      // 按 action 分流处理每条数据
      for (const item of dto.data) {
        switch (item.action) {
          // ---- 新增 ----
          case 'create': {
            const res = await client.query<DailyTaskRow>(
              `INSERT INTO daily_tasks (user_id, task_date, difficulty, content, completed_status)
               VALUES ($1, $2, $3, $4, $5)
               RETURNING *`,
              [userId, dto.task_date, item.difficulty, item.content, item.completed_status],
            );
            result.push(res.rows[0]);
            break;
          }

          // ---- 修改 ----
          case 'update': {
            // WHERE 带 id + user_id，防止越权修改别人的任务
            const res = await client.query<DailyTaskRow>(
              `UPDATE daily_tasks
               SET difficulty = $1, content = $2, completed_status = $3, updated_at = NOW()
               WHERE id = $4 AND user_id = $5
               RETURNING *`,
              [item.difficulty, item.content, item.completed_status, item.id, userId],
            );
            // rowCount=0 说明任务不存在或不属于当前用户，跳过（不抛错，避免单条失败影响整体）
            if (res.rowCount && res.rowCount > 0) {
              result.push(res.rows[0]);
            }
            break;
          }

          // ---- 删除 ----
          case 'delete': {
            await client.query(
              'DELETE FROM daily_tasks WHERE id = $1 AND user_id = $2',
              [item.id, userId],
            );
            break;
          }

          default:
            break;
        }
      }

      await client.query('COMMIT'); // 提交事务：所有操作生效
      return result;
    } catch (err) {
      await client.query('ROLLBACK'); // 回滚事务：撤销所有操作
      throw err; // 把错误抛出去，让全局异常过滤器处理
    } finally {
      client.release(); // 无论成功失败，都要把连接归还连接池
    }
  }

  // ============ 统计：按年统计每月任务数据 ============
  // 返回 12 个月的数据：每月总数、完成数、未完成数、进行中数
  async monthlyStats(
    userId: string,
    year: number,
  ): Promise<
    { month: number; total: number; completed: number; uncompleted: number; processing: number }[]
  > {
    const res = await this.db.query(
      // COUNT(*) FILTER (WHERE ...) 是 PostgreSQL 特有语法，叫"条件聚合"
      // 等价于 SUM(CASE WHEN ... THEN 1 ELSE 0 END)，但更简洁
      // EXTRACT(MONTH FROM task_date) 从 DATE 提取月份（1-12）
      `SELECT
         EXTRACT(MONTH FROM task_date)::int AS month,
         COUNT(*) AS total,
         COUNT(*) FILTER (WHERE completed_status = 'completed')   AS completed,
         COUNT(*) FILTER (WHERE completed_status = 'uncompleted') AS uncompleted,
         COUNT(*) FILTER (WHERE completed_status = 'processing')  AS processing
       FROM daily_tasks
       WHERE user_id = $1
         AND EXTRACT(YEAR FROM task_date) = $2
       GROUP BY EXTRACT(MONTH FROM task_date)
       ORDER BY month`,
      [userId, year],
    );

    // pg 驱动把 COUNT 返回值当字符串，需要转成 number
    const stats = res.rows as {
      month: number;
      total: string;
      completed: string;
      uncompleted: string;
      processing: string;
    }[];

    // 数据库只返回有任务的月份，没任务的月份不返回
    // 前端需要 12 个月都有数据，所以手动补齐为 0
    const map = new Map(stats.map(row => [row.month, row]));
    return Array.from({ length: 12 }, (_, i) => {
      const month = i + 1;
      const row = map.get(month);
      return {
        month,
        total: Number(row?.total ?? 0),
        completed: Number(row?.completed ?? 0),
        uncompleted: Number(row?.uncompleted ?? 0),
        processing: Number(row?.processing ?? 0),
      };
    });
  }
}