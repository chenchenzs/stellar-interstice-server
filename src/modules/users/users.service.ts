import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { PG_POOL } from '../database/database.constants.js';
import { Pool } from 'pg';

export interface UserFullRow {
  id: string;
  username: string;
  email: string | null;
  role: string;
  preferences: Record<string, unknown>;
}

@Injectable()
export class UsersService {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) { }

  async getUserinfo(userId: string) {
    const res = await this.pool.query<UserFullRow>(
      'SELECT id, username, email, role, preferences FROM users WHERE id = $1',
      [userId],
    );
    if (res.rowCount === 0) {
      throw new NotFoundException('用户不存在');
    } return res.rows[0];
  }

  async updatePreferences(userId: string, preferences: Record<string, unknown>) {
    const res = await this.pool.query<UserFullRow>(
      `UPDATE users
       SET preferences = preferences || $1::jsonb
       WHERE id = $2
       RETURNING id, username, email, role, preferences` ,
      [JSON.stringify(preferences), userId],
    ); if (res.rowCount === 0) {
      throw new NotFoundException('用户不存在');
    }
    return res.rows[0];
  }
}
