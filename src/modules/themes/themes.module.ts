import { Module } from '@nestjs/common';
import { ThemesController } from './themes.controller.js';
import { ThemesService } from './themes.service.js';
import { UploadModule } from '../upload/upload.module.js';

@Module({
  // themes 要用 UploadService 来管理文件引用，所以必须导入 UploadModule
  imports: [UploadModule],
  controllers: [ThemesController],
  providers: [ThemesService],
})
export class ThemesModule {}