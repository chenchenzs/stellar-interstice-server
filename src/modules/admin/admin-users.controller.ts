import { Controller, Get, Patch, Param, Body, Query, UseGuards } from '@nestjs/common';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { AdminUsersService } from './admin-users.service.js';
import { AdminUsersQueryDto, UpdateUserStatusDto } from './admin-users.dto.js';

@Controller('admin/users')
@UseGuards(RolesGuard)   // 这个 controller 的每个接口都经过角色检查
@Roles('admin')          // 要求 admin 角色
export class AdminUsersController {
  constructor(private readonly adminUsersService: AdminUsersService) {}

  @Get('page')
  async userList(@Query() query: AdminUsersQueryDto) {
    console.log(query,'query userList');
    
    return this.adminUsersService.users(query);
  }

  @Patch(':id/status')
  async updateUserStatus(
    @Param('id') id: string,
    @Body() dto: UpdateUserStatusDto,
  ) {
    return this.adminUsersService.updateStatus(id, dto.is_active);
  }
}