import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { ValidationPipe } from '@nestjs/common';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

async function bootstrap() {
  mkdirSync(join(process.cwd(), 'uploads'), { recursive: true });
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.useStaticAssets(join(process.cwd(), 'uploads'), { prefix: '/uploads/' });
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true, // 自动剥离 DTO 未声明的属性
    forbidNonWhitelisted: false, // 未知属性忽略而非报 400
    transform: true, // 启用自动类型转换
    transformOptions: {
      enableImplicitConversion: true, // 启用隐式转换
    },
  }));
  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
