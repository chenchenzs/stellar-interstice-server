import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { PG_POOL } from '../database/database.constants.js';
import { Pool } from 'pg';

export interface UserFullRow {
  id: string;
  username: string;
  email: string | null;
  role: string;
  preferences: Record<string, unknown>;
  theme: {
    id: string;
    title: string;
    background_url: string | null;
    background_color: string | null;
    description: string | null;
  } | null;
}

@Injectable()
export class UsersService {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) { }

 async getUserinfo(userId: string) {
    const res = await this.pool.query(
      `SELECT u.id, u.username, u.email, u.role, u.preferences,
         t.id AS theme__id,
         t.title AS theme__title,
         t.background_url AS theme__background_url,
         t.background_color AS theme__background_color,
         t.description AS theme__description
      FROM users u
      LEFT JOIN themes t ON t.user_id = u.id AND t.is_active = TRUE
      WHERE u.id = $1`,
      [userId],
    );
    if (res.rowCount === 0) {
      throw new NotFoundException('用户不存在');
    }
    const row = res.rows[0];
    const theme = row.theme__id
      ? {
          id: row.theme__id,
          title: row.theme__title,
          background_url: row.theme__background_url,
          background_color: row.theme__background_color,
          description: row.theme__description,
        }
      : null;
    return {
      id: row.id,
      username: row.username,
      email: row.email,
      role: row.role,
      preferences: row.preferences,
      theme,
    };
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
