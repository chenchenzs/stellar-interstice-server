import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';

export interface UploadRow {
  id: string;
  path: string;
  category: string;
  origin_name: string;
  mime_type: string;
  size: string; // BIGINT 在 pg 里默认以字符串返回
  used: boolean;
  created_at: Date;
}

@Injectable()
export class UploadService {
  constructor(private readonly db: DatabaseService) {}

  /**
   * 文件落盘后调用：在 uploads 表登记一条记录，初始 used=false（未被引用）
   */
  async register(
    path: string,
    category: string,
    originName: string,
    mimeType: string,
    size: number,
  ) {
    const res = await this.db.query<Pick<UploadRow, 'id' | 'path' | 'used'>>(
      `INSERT INTO uploads (path, category, origin_name, mime_type, size)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, path, used`,
      [path, category, originName, mimeType, size],
    );
    return res.rows[0];
  }

  /**
   * 业务保存后调用：把文件标记为已被引用，定时任务不会清理
   */
  async markUsed(path: string): Promise<void> {
    await this.db.query('UPDATE uploads SET used = TRUE WHERE path = $1', [path]);
  }

  /**
   * 换图/删除主题时调用：释放引用，进入回收宽限期
   */
  async release(path: string): Promise<void> {
    await this.db.query('UPDATE uploads SET used = FALSE WHERE path = $1', [path]);
  }

  /**
   * 定时任务调用：找出未被引用且超过宽限期的记录
   */
  async findStale(graceHours: number): Promise<Array<{ id: string; path: string }>> {
    const res = await this.db.query<{ id: string; path: string }>(
      `SELECT id, path
       FROM uploads
       WHERE used = FALSE
         AND created_at < NOW() - ($1 || 'hours')::interval`,
      [String(graceHours)],
    );
    return res.rows;
  }

  /**
   * 磁盘文件删除成功后调用：删除账本记录
   */
  async remove(id: string): Promise<void> {
    await this.db.query('DELETE FROM uploads WHERE id = $1', [id]);
  }
}