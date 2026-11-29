import {
  BadRequestException,
  Controller,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname, join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { UploadService } from './upload.service.js';

// 允许的子目录白名单，防止传 category=../../etc 之类的路径穿越
const ALLOWED_CATEGORIES = new Set(['themes', 'avatars', 'attachments']);

const ALLOWED_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

@Controller('upload')
export class UploadController {
  constructor(private readonly uploadService: UploadService) {}

  @Post()
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        // destination 是函数，根据 category 动态返回目录
        destination: (req, _file, cb) => {
          const category = (req.query?.category as string) || 'attachments';
          if (!ALLOWED_CATEGORIES.has(category)) {
            return cb(new BadRequestException(`不支持的上传类型: ${category}`), '');
          }
          // 按需创建子目录（recursive 保证已存在不报错）
          const dir = join(process.cwd(), 'uploads', category);
          mkdirSync(dir, { recursive: true });
          cb(null, dir);
        },
        filename: (_req, file, cb) => {
          const ext = extname(file.originalname).toLowerCase();
          cb(null, randomBytes(16).toString('hex') + ext);
        },
      }),
      fileFilter: (_req, file, cb) => {
        if (!ALLOWED_MIME.has(file.mimetype)) {
          return cb(new BadRequestException('只允许上传 png/jpeg/webp/gif 图片'), false);
        }
        cb(null, true);
      },
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  async upload(
    @Query('category') category = 'attachments',
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException('请选择要上传的文件');
    }
    const url = `/uploads/${category}/${file.filename}`;
    await this.uploadService.register(url, category, file.originalname, file.mimetype, file.size);
    return { url };
  }
}