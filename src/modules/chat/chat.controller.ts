import { Body, Controller, Delete, Get, NotFoundException, Param, ParseIntPipe, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { ChatService } from './chat.service.js';
import { ChatDto, CreateSessionDto, ListMessagesDto } from './chat.dto.js';

@Controller('chat')
export class ChatController {
  constructor(private readonly chatService: ChatService) { }

  // @Controller('chat') + @Post()（不带路径参数）=> 对外就是 POST /chat
  @Post()
  chat(@Req() req: Request, @Body() dto: ChatDto) {
    return this.chatService.chat(dto, req.user!.userId);
  }

  // 新建对话窗口：返回的 id 即 thread_id
  @Post('sessions')
  createSession(@Req() req: Request, @Body() dto: CreateSessionDto) {
    return this.chatService.createSession(req.user!.userId, dto);
  }

  // 当前用户的会话列表（左侧历史栏）
  @Get('sessions')
  listSessions(@Req() req: Request) {
    return this.chatService.listSessions(req.user!.userId);
  }

   // 某个会话的历史消息（游标分页，时间正序）；归属校验在 service 里，越权统一 404
  @Get('sessions/:id/messages')
  listMessages(
    @Req() req: Request,
    @Param('id', new ParseIntPipe({ exceptionFactory: () => new NotFoundException('会话不存在') }))
    id: number,
    @Query() query: ListMessagesDto,
  ) {
    return this.chatService.listMessages(id, req.user!.userId, query.before, query.limit);
  }

  // 删除会话：只能删自己的；id 非数字也统一 404，不暴露参数类型
  @Delete('sessions/:id')
  async deleteSession(
    @Req() req: Request,
    @Param('id', new ParseIntPipe({ exceptionFactory: () => new NotFoundException('会话不存在') }))
    id: number,
  ) {
    await this.chatService.deleteSession(id, req.user!.userId);
  }


}