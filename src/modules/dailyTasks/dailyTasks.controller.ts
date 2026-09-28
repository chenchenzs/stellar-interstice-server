import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { DailyTasksService } from './dailyTasks.service.js';
import {
  CreateDailyTasksDto,
  SaveDailyTasksDto,
  UpdateDailyTaskDto,
} from './dailyTasks.dto.js';

// @Controller('daily-tasks') 设置路由前缀，所有接口都在 /daily-tasks 下
@Controller('daily-tasks')
export class DailyTasksController {
  constructor(private readonly dailyTasksService: DailyTasksService) {}

  // ============ 查询任务列表 ============
  // GET /daily-tasks?date=2026-09-27          → 查某一天
  // GET /daily-tasks?startDate=...&endDate=... → 查日期范围（日历用）
  @Get('list')
  list(
    @Req() req: Request,                    // 从请求中获取用户信息（来自 token）
    @Query('date') date?: string,            // @Query 取 URL 上的查询参数
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const userId = req.user!.userId; // 关键：用户 ID 从 token 取，不信前端传的 user_id

    if (date) {
      return this.dailyTasksService.listByDate(userId, date);
    }
    if (startDate && endDate) {
      return this.dailyTasksService.listByRange(userId, startDate, endDate);
    }
    // 两个参数都没传 → 返回空数组，防止全表扫描
    return [];
  }

  // ============ 统计：按年统计每月数据 ============
  // GET /daily-tasks/stats?year=2026
  // 注意：这个路由要放在 @Get(':id') 之前，否则 'stats' 会被当成 id 参数
  @Get('stats')
  monthlyStats(@Req() req: Request, @Query('year') year: string) {
    const y = parseInt(year, 10);
    if (isNaN(y)) return []; // 年份不合法返回空
    return this.dailyTasksService.monthlyStats(req.user!.userId, y);
  }

  // ============ 批量保存某天全部任务（前端主用）============
  // PUT /daily-tasks/batch
  // 前端点"确定"时调用，一次保存当天所有任务
  @Put('batch')
  saveBatch(@Req() req: Request, @Body() dto: SaveDailyTasksDto) {
    return this.dailyTasksService.saveBatch(req.user!.userId, dto);
  }

  // ============ 新增单条任务（备用）============
  // POST /daily-tasks
  @Post()
  create(@Req() req: Request, @Body() dto: CreateDailyTasksDto) {
    return this.dailyTasksService.create(req.user!.userId, dto);
  }

  // ============ 更新单条任务（备用）============
  // PUT /daily-tasks/:id
  @Put(':id')
  update(
    @Req() req: Request,
    @Param('id') id: string, // @Param 取 URL 路径上的参数
    @Body() dto: UpdateDailyTaskDto,
  ) {
    return this.dailyTasksService.update(req.user!.userId, id, dto);
  }

  // ============ 删除单条任务（备用）============
  // DELETE /daily-tasks/:id
  @Delete(':id')
  remove(@Req() req: Request, @Param('id') id: string) {
    return this.dailyTasksService.remove(req.user!.userId, id);
  }
}
