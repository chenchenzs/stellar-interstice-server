import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Req } from "@nestjs/common";
import type { Request } from "express";
import { ThemesService } from "./themes.service.js";
import { CreateThemeDto, UpdateThemeDto } from "./themes.dto.js";

@Controller('themes')
export class ThemesController {
  constructor(private readonly themesService: ThemesService) {}

  @Get()
  list(@Req() req: Request) {
    return this.themesService.list(req.user!.userId);  // 来自 token，不信前端
  }

  @Post()
  create(@Req() req: Request, @Body() dto: CreateThemeDto) {
    return this.themesService.create(req.user!.userId, dto);
  }

  @Put(':id')
  update(@Req() req: Request, @Param('id') id: string, @Body() dto: UpdateThemeDto) {
    return this.themesService.update(req.user!.userId, id, dto);
  }

  @Delete(':id')
  remove(@Req() req: Request, @Param('id') id: string) {
    return this.themesService.remove(req.user!.userId, id);
  }
  
  // 启用主题：同一用户只能有一个启用主题，启用此主题会自动关闭其他
  @Patch(':id/enable')
  enable(@Req() req: Request, @Param('id') id: string) {
    return this.themesService.enable(req.user!.userId, id);
  }
}