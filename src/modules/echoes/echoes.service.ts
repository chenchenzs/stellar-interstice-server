import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import { CreateEchoDto, ListEchoesDto, UpdateEchoDto } from './echoes.dto.js';

// 数据库行结构：pg 驱动把 BIGINT 解析为 string，时间戳解析为 Date
export interface EchoRow {
  id: string;
  user_id: string;
  content: string;
  source: string | null;
  remark: string | null;
  created_at: Date;
  updated_at: Date;
}

@Injectable()
export class EchoesService {
  constructor(private readonly db: DatabaseService) {}

  // 列表：永远带 user_id 过滤，只能看到自己的回声；其余条件按 query 动态追加
  async list(userId: string, query: ListEchoesDto): Promise<EchoRow[]> {
    // 区间顺序校验：开始日期晚于结束日期没有意义，直接 400
    if (
      query.startDate &&
      query.endDate &&
      new Date(query.startDate) > new Date(query.endDate)
    ) {
      throw new BadRequestException('开始日期不能晚于结束日期');
    }

    // 动态条件的两个搭档：
    // - conditions 收集 SQL 片段，最后用 AND 拼进 WHERE
    // - params 收集绑定值，序号靠数组长度自动推算（$1 已被 userId 占用）
    const conditions: string[] = ['user_id = $1'];
    const params: unknown[] = [userId];

    // ① 来源：精确匹配。标签类字段用 = ，不用模糊
    if (query.source?.trim()) {
      params.push(query.source.trim());
      conditions.push(`source = $${params.length}`);
    }

    // ② 内容关键字：ILIKE 模糊匹配（不区分大小写）
    // 用户输入里的 % _ \ 是 ILIKE 的特殊字符，必须转义，否则搜"50%"会匹配一堆
    if (query.keyword?.trim()) {
      const escaped = query.keyword.trim().replace(/[\\%_]/g, '\\$&');
      params.push(`%${escaped}%`);
      conditions.push(`content ILIKE $${params.length} ESCAPE '\\'`);
    }

    // ③ 日期区间：半开区间 [startDate 00:00, endDate 次日 00:00)
    // 上界用 < 次日零点，而不是 <= 当天 23:59:59，保证结束日当天数据一条不丢
    if (query.startDate) {
      params.push(query.startDate);
      conditions.push(`created_at >= $${params.length}::date`);
    }
    if (query.endDate) {
      params.push(query.endDate);
      conditions.push(
        `created_at < ($${params.length}::date + INTERVAL '1 day')`,
      );
    }

    const res = await this.db.query<EchoRow>(
      `SELECT id, user_id, content, source, remark, created_at, updated_at
       FROM echoes
       WHERE ${conditions.join(' AND ')}
       ORDER BY created_at DESC, id DESC`,
      params,
    );
    return res.rows;
  }

  // 详情：不存在 OR 是别人的回声，统一 404，不暴露资源是否存在（防越权探测）
  async detail(userId: string, id: string): Promise<EchoRow> {
    const res = await this.db.query<EchoRow>(
      'SELECT * FROM echoes WHERE id = $1 AND user_id = $2',
      [id, userId],
    );
    if (res.rowCount === 0) {
      throw new NotFoundException('回声不存在');
    }
    return res.rows[0];
  }

  async create(userId: string, dto: CreateEchoDto): Promise<EchoRow> {
    const content = dto.content.trim();
    if (content.length === 0) {
      throw new BadRequestException('回声内容不能为空');
    }
    const res = await this.db.query<EchoRow>(
      `INSERT INTO echoes (user_id, content, source, remark)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [
        userId,
        content,
        // 选填字段：空串/纯空格统一归一化为 NULL，与可空列语义一致
        this.optionalText(dto.source),
        this.optionalText(dto.remark),
      ],
    );
    return res.rows[0];
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateEchoDto,
  ): Promise<EchoRow> {
    // 先做归属校验：WHERE 同时带 id 和 user_id
    const existed = await this.db.query<EchoRow>(
      'SELECT * FROM echoes WHERE id = $1 AND user_id = $2',
      [id, userId],
    );
    if (existed.rowCount === 0) {
      throw new NotFoundException('回声不存在');
    }
    const old = existed.rows[0];

    // 部分更新三态合并：
    // undefined（字段没传）→ 保留原值；null（显式传 null）→ 清空；有值 → 更新
    const content =
      dto.content === undefined ? old.content : dto.content.trim();
    if (content.length === 0) {
      throw new BadRequestException('回声内容不能为空');
    }
    const source =
      dto.source === undefined ? old.source : this.optionalText(dto.source);
    const remark =
      dto.remark === undefined ? old.remark : this.optionalText(dto.remark);

    const res = await this.db.query<EchoRow>(
      `UPDATE echoes
       SET content = $1, source = $2, remark = $3, updated_at = NOW()
       WHERE id = $4 AND user_id = $5
       RETURNING *`,
      [content, source, remark, id, userId],
    );
    return res.rows[0];
  }

  // 删除：归属条件直接写进 DELETE，rowCount=0 说明不存在或不属于自己，统一 404
  async remove(userId: string, id: string): Promise<void> {
    const res = await this.db.query(
      'DELETE FROM echoes WHERE id = $1 AND user_id = $2',
      [id, userId],
    );
    if (res.rowCount === 0) {
      throw new NotFoundException('回声不存在');
    }
  }

  // 选填文本归一化：null/undefined/空串/纯空格 → null，其余去首尾空格
  private optionalText(value: string | null | undefined): string | null {
    const trimmed = value?.trim();
    return trimmed ? trimmed : null;
  }
}
