import { Module } from '@nestjs/common';
import { EchoesController } from './echoes.controller.js';
import { EchoesService } from './echoes.service.js';

// DatabaseModule 是全局模块，无需在这里 import 即可注入 DatabaseService
@Module({
  controllers: [EchoesController],
  providers: [EchoesService],
})
export class EchoesModule {}
