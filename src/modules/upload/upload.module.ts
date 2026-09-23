import { Module } from '@nestjs/common';
import { UploadController } from './upload.controller.js';
import { UploadService } from './upload.service.js';
import { CleanupService } from './cleanup.service.js';

@Module({
  controllers: [UploadController],
  providers: [UploadService, CleanupService],
  // 导出 UploadService，让 themes 模块可以注入它
  exports: [UploadService],
})
export class UploadModule {}