import { Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import { UploadService } from '../upload/upload.service.js';
import { CreateThemeDto, UpdateThemeDto } from './themes.dto.js';

export interface ThemeRow {
  id: string;
  user_id: string;
  title: string;
  background_url: string | null;
  background_color: string | null;
  description: string | null;
  created_at: Date;
  is_active: boolean;
  updated_at: Date;
}

@Injectable()
export class ThemesService {
  constructor(
    private readonly db: DatabaseService,
    private readonly uploadService: UploadService,
  ) { }

  // 列表：只能查当前用户的主题
  async list(userId: string) {
    const res = await this.db.query<ThemeRow>(
      'SELECT * FROM themes WHERE user_id = $1 ORDER BY created_at DESC',
      [userId],
    );
    return res.rows;
  }

  async create(userId: string, dto: CreateThemeDto) {
    const res = await this.db.query<ThemeRow>(
      `INSERT INTO themes (user_id, title, background_url, background_color, description)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [
        userId,
        dto.title,
        dto.background_url ?? null,
        dto.background_color ?? null,
        dto.description ?? null,
      ],
    );
    // 背景图被主题引用 → 标记 used=true，定时任务不会清理
    if (dto.background_url) {
      await this.uploadService.markUsed(dto.background_url);
    }
    return res.rows[0];
  }

  async update(userId: string, id: string, dto: UpdateThemeDto) {
    // 注意：WHERE 同时带 id 和 user_id，防止越权修改别人的主题
    const existed = await this.db.query<ThemeRow>(
      'SELECT * FROM themes WHERE id = $1 AND user_id = $2',
      [id, userId],
    );
    if (existed.rowCount === 0) {
      // 不存在 OR 是别人的主题，统一返回 404，不暴露资源是否存在
      throw new NotFoundException('主题不存在');
    }
    const old = existed.rows[0];

    // 部分更新三态合并：undefined（没传）保留原值；null（显式传）清空；有值则更新
    const title = dto.title === undefined ? old.title : dto.title;
    const newBg =
      dto.background_url === undefined ? old.background_url : dto.background_url;
    const background_color =
      dto.background_color === undefined ? old.background_color : dto.background_color;
    const description =
      dto.description === undefined ? old.description : dto.description;

    const res = await this.db.query<ThemeRow>(
      `UPDATE themes
       SET title = $1, background_url = $2, background_color = $3, description = $4, updated_at = NOW()
       WHERE id = $5 AND user_id = $6
       RETURNING *`,
      [title, newBg, background_color, description, id, userId],
    );

    // 维护背景图引用：只要新旧值不同就要处理
    // - 换新图：新图 markUsed，旧图 release
    // - 清空图：旧图 release（否则旧图成为永久孤儿文件）
    if (newBg !== old.background_url) {
      if (newBg) {
        await this.uploadService.markUsed(newBg);
      }
      if (old.background_url) {
        await this.uploadService.release(old.background_url);
      }
    }
    return res.rows[0];
  }

  async remove(userId: string, id: string) {
    const existed = await this.db.query<Pick<ThemeRow, 'background_url'>>(
      'SELECT background_url FROM themes WHERE id = $1 AND user_id = $2',
      [id, userId],
    );
    if (existed.rowCount === 0) {
      throw new NotFoundException('主题不存在');
    }

    await this.db.query('DELETE FROM themes WHERE id = $1', [id]);

    // 不直接删文件，统一释放引用交给定时任务回收
    if (existed.rows[0].background_url) {
      await this.uploadService.release(existed.rows[0].background_url);
    }
  }

  
  /**
   * 启用指定主题：同一用户只能有一个启用主题
   * 用事务保证原子性：先把该用户所有主题设为未启用，再把目标设为启用
   */
  async enable(userId: string, id: string) {
    // 启用默认主题：关闭所有自定义主题即可
    if (id === '0') {
      await this.db.query(
        'UPDATE themes SET is_active = FALSE, updated_at = NOW() WHERE user_id = $1',
        [userId],
      );
      return null;
    }

    // 先确认主题存在且属于当前用户
    const existed = await this.db.query(
      'SELECT id FROM themes WHERE id = $1 AND user_id = $2',
      [id, userId],
    );
    if (existed.rowCount === 0) {
      throw new NotFoundException('主题不存在');
    }

    const client = await this.db.getClient();
    try {
      await client.query('BEGIN');
      // 1. 把该用户所有主题设为未启用
      await client.query(
        'UPDATE themes SET is_active = FALSE, updated_at = NOW() WHERE user_id = $1',
        [userId],
      );
      // 2. 把目标主题设为启用
      const res = await client.query<ThemeRow>(
        'UPDATE themes SET is_active = TRUE, updated_at = NOW() WHERE id = $1 RETURNING *',
        [id],
      );
      await client.query('COMMIT');
      return res.rows[0];
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
}