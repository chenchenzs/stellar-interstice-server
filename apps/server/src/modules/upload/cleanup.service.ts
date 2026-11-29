import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { UploadService } from './upload.service.js';

// 宽限期：上传后 7 天内仍未被业务引用，才认定为未引用文件
const GRACE_HOURS = 7 * 24;

@Injectable()
export class CleanupService {
  private readonly logger = new Logger(CleanupService.name);

  constructor(private readonly uploadService: UploadService) {}

  /**
   * 每周整点执行一次，清理超过宽限期的未引用文件
   */
  @Cron(CronExpression.EVERY_WEEK)
  async cleanupOrphanFiles(): Promise<void> {
    const stale = await this.uploadService.findStale(GRACE_HOURS);
    if (stale.length === 0) {
      return;
    }

    let deleted = 0;
    for (const row of stale) {
      try {
        const filePath = join(process.cwd(), row.path);
        await unlink(filePath);              // 先删磁盘文件
        await this.uploadService.remove(row.id); // 再删账本记录
        deleted++;
      } catch (err) {
        // 单个文件失败不影响其他文件清理
        this.logger.warn(`清理失败 ${row.path}: ${(err as Error).message}`);
      }
    }
    this.logger.log(`本次清理未引用的文件 ${deleted}/${stale.length} 个`);
  }
}