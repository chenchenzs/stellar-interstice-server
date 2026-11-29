import { Inject, Injectable, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Redis } from 'ioredis';
import { DatabaseService } from '../database/database.service.js';
import { AdminUsersQueryDto, AdminUserRow } from './admin-users.dto.js';
import { REDIS_CLIENT } from '../redis/redis.constants.js';
import { utcToTimestamp } from '@/common/utils/utils.js';

@Injectable()
export class AdminUsersService {
  constructor(
    private readonly db: DatabaseService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) { }

  async users(query: AdminUsersQueryDto) {
    const { username, email, role, is_active, pageNum, pageSize } = query;
    const offset = (pageNum - 1) * pageSize;

    // 构建查询条件
    const conditions: string[] = [];
    const params: any[] = [];

    // 固定排除管理员账号：不允许在用户列表中查看/操作 admin
    conditions.push('role <> $' + (params.length + 1));
    params.push('admin');

    if (username) {
      conditions.push('username ILIKE $' + (params.length + 1));
      params.push('%' + username + '%');
    }

    // 邮箱：和 username 一样走 ILIKE 模糊匹配；email 列为 NULL 的行天然不匹配
    if (email) {
      conditions.push('email ILIKE $' + (params.length + 1));
      params.push('%' + email + '%');
    }

    if (role) {
      conditions.push('role = $' + (params.length + 1));
      params.push(role);
    }

    // 状态：必须用 !== undefined 判断，false 是合法筛选值，写 if (is_active) 会漏掉"查禁用"
    if (is_active !== undefined) {
      conditions.push('is_active = $' + (params.length + 1));
      params.push(is_active);
    }

    const whereClause = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';

    // 查询列表
    const listSql = `
      SELECT id, username, email, role, is_active, created_at, updated_at
      FROM users
      ${whereClause}
      ORDER BY created_at DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}
    `;
    params.push(pageSize, offset);

    const listResult = await this.db.query<AdminUserRow>(listSql, params);

    // 查询总数（用于分页）
    const countSql = `
      SELECT COUNT(*) as total
      FROM users
      ${whereClause}
    `;
    const countResult = await this.db.query<{ total: string }>(countSql, params.slice(0, -2)); // 去掉 limit/offset

    return {
      list: listResult.rows.map((row) => ({
        ...row,
        created_at: utcToTimestamp(row.created_at),
        updated_at: utcToTimestamp(row.updated_at),
      })),
      total: parseInt(countResult.rows[0].total, 10),
      pageNum,
      pageSize,
    };
  }

  // 启用/禁用账号
  async updateStatus(id: string, is_active: boolean) {
    // 先查目标账号：不存在 → 404；管理员账号 → 403（防止绕过列表直接调接口）
    const found = await this.db.query<Pick<AdminUserRow, 'id' | 'role'>>(
      'SELECT id, role FROM users WHERE id = $1',
      [id],
    );
    if (found.rowCount === 0) {
      throw new NotFoundException('用户不存在');
    }
    if (found.rows[0].role === 'admin') {
      throw new ForbiddenException('不能操作管理员账号');
    }

    const sql = `
      UPDATE users
      SET is_active = $1, updated_at = NOW()
      WHERE id = $2
      RETURNING id, username, email, role, is_active, created_at, updated_at
    `;
    const result = await this.db.query<AdminUserRow>(sql, [is_active, id]);

    // 禁用时立即踢掉该用户的在线会话，旧 token 随之失效（鉴权守卫只认 Redis 会话）
    if (!is_active) {
      const oldToken = await this.redis.get(`user:token:${id}`);
      if (oldToken) {
        await this.redis.del(`sess:${oldToken}`);
      }
      await this.redis.del(`user:token:${id}`);
    }

    const row = result.rows[0];
    return {
      ...row,
      created_at: utcToTimestamp(row.created_at),
      updated_at: utcToTimestamp(row.updated_at),
    };
  }
}