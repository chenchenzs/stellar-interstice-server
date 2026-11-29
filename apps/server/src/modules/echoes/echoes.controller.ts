import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { EchoesService } from './echoes.service.js';
import {
  CreateEchoDto,
  ListEchoesDto,
  UpdateEchoDto,
} from './echoes.dto.js';

// @Controller('echoes') => 路由前缀 /echoes；全局 AuthGuard 保证进来的都是已登录用户
@Controller('echoes')
export class EchoesController {
  constructor(private readonly echoesService: EchoesService) {}

  // GET /echoes —— 当前用户的回声列表，支持 source/keyword/startDate/endDate 可选过滤
  // 例：/echoes?source=对话&keyword=仙剑&startDate=2026-11-01&endDate=2026-11-16
  @Get()
  list(@Req() req: Request, @Query() query: ListEchoesDto) {
    return this.echoesService.list(req.user!.userId, query); // userId 只信 token，不信前端
  }

  // GET /echoes/:id —— 单条详情
  @Get(':id')
  detail(@Req() req: Request, @Param('id') id: string) {
    return this.echoesService.detail(req.user!.userId, id);
  }

  // POST /echoes —— 新增；body 由全局 ValidationPipe 按 CreateEchoDto 校验并剥离未知字段
  @Post()
  create(@Req() req: Request, @Body() dto: CreateEchoDto) {
    return this.echoesService.create(req.user!.userId, dto);
  }

  // PUT/PATCH /echoes/:id —— 部分更新（DTO 字段全可选，支持只传改动项）
  // 同时注册两个方法装饰器：前端无论用 PUT 还是 PATCH 都命中同一个处理函数
  @Put(':id')
  @Patch(':id')
  update(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: UpdateEchoDto,
  ) {
    return this.echoesService.update(req.user!.userId, id, dto);
  }

  // DELETE /echoes/:id —— 删除
  @Delete(':id')
  remove(@Req() req: Request, @Param('id') id: string) {
    return this.echoesService.remove(req.user!.userId, id);
  }
}
