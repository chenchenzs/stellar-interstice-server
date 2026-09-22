import { Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import { AdminUsersQueryDto, AdminUserRow } from './admin-users.dto.js';
import { utcToTimestamp } from '@/common/utils/utils.js';

@Injectable()
export class AdminUsersService {
  constructor(private readonly db: DatabaseService) { }

  async users(query: AdminUsersQueryDto) {
    const { username, role, pageNum, pageSize } = query;
    const offset = (pageNum - 1) * pageSize;

    // 构建查询条件
    const conditions: string[] = [];
    const params: any[] = [];

    if (username) {
      conditions.push('username ILIKE $' + (params.length + 1));
      params.push('%' + username + '%');
    }

    if (role) {
      conditions.push('role = $' + (params.length + 1));
      params.push(role);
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
  async updateStatus(id: string, isActive: boolean) {
    const sql = `
      UPDATE users
      SET is_active = $1, updated_at = NOW()
      WHERE id = $2
      RETURNING id, username, email, role, is_active, created_at, updated_at
    `;
    const result = await this.db.query<AdminUserRow>(sql, [isActive, id]);

    if (result.rowCount === 0) {
      throw new NotFoundException('用户不存在');
    }

    const row = result.rows[0];
    return {
      ...row,
      created_at: utcToTimestamp(row.created_at),
      updated_at: utcToTimestamp(row.updated_at),
    };
  }
}