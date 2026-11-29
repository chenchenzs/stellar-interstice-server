import { Body, Controller, Get, Patch, Req } from '@nestjs/common';
import type { Request } from 'express';
import { UserFullRow, UsersService } from './users.service.js';
import { UpdatePreferencesDto } from './users.dto.js';

@Controller('userinfo')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  getUserinfo(@Req() req: Request): Promise<UserFullRow> {
    return this.usersService.getUserinfo(req.user!.userId);
  }

  @Patch('preferences')
  updatePreferences(@Req() req: Request, @Body() dto: UpdatePreferencesDto): Promise<UserFullRow> {
    return this.usersService.updatePreferences(req.user!.userId, dto.preferences);
  }
}