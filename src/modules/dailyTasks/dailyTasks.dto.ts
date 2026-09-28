// class-validator 提供各种校验装饰器，class-transformer 用于嵌套对象转换
import { Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

// ============== 枚举定义 ==============
// 用 as const 让数组里的值变成字面量类型，这样 TypeScript 能精确推断
// 难度：pain 困难 / hard 挑战 / normal 日常（与前端字典完全一致）
export const DIFFICULTY = ['pain', 'hard', 'normal'] as const;
export type Difficulty = (typeof DIFFICULTY)[number]; // 类型 = 'pain' | 'hard' | 'normal'

// 完成状态：completed 已完成 / processing 进行中 / uncompleted 失败
export const COMPLETION_STATUS = ['completed', 'processing', 'uncompleted'] as const;
export type CompletionStatus = (typeof COMPLETION_STATUS)[number];

// 批量保存时每条任务的操作类型：
//   create  → 新增（无 id 或 id 为前端临时值，后端重新生成）
//   update  → 修改已有任务（带真实 id）
//   delete  → 删除已有任务（带真实 id，其他字段可不传）
export const TASK_ACTION = ['create', 'update', 'delete'] as const;
export type TaskAction = (typeof TASK_ACTION)[number];

// ============== 新增单条任务 ==============
// 前端调用 POST /daily-tasks 时传这个结构
export class CreateDailyTasksDto {
  // @IsDateString 校验是合法的日期字符串，格式如 '2026-09-27'
  // 不传会报 400，因为这里没有 @IsOptional
  @IsDateString()
  task_date: string;

  // @IsIn 限制值必须在枚举数组里
  @IsIn(DIFFICULTY)
  difficulty: Difficulty;

  @IsString()
  @MaxLength(500) // 内容最多 500 字符
  content: string;
  // 注意：completed_status 不在新增 DTO 里，新任务默认 processing，由数据库 DEFAULT 决定
}

// ============== 更新单条任务 ==============
// 前端调用 PUT /daily-tasks/:id 时传，所有字段都可选（可能只改状态或只改内容）
export class UpdateDailyTaskDto {
  @IsOptional() // @IsOptional 表示这个字段可以不传
  @IsIn(DIFFICULTY)
  difficulty?: Difficulty;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  content?: string;

  @IsOptional()
  @IsIn(COMPLETION_STATUS)
  completed_status?: CompletionStatus;
}

// ============== 批量保存时单条任务的结构 ==============
// 前端调用 PUT /daily-tasks/batch 时，data 数组里每个元素的结构
export class TaskItemDto {
  // 前端可能带自己生成的临时 id，后端不存，由数据库重新生成
  @IsOptional()
  @IsString()
  id?: string;

  // 操作类型：create / update / delete
  @IsIn(TASK_ACTION)
  action: TaskAction;

  // 只有 create 和 update 时才校验难度/内容/状态；delete 时这些字段可选（后端忽略）
  @ValidateIf((o: TaskItemDto) => o.action === 'create' || o.action === 'update')
  @IsIn(DIFFICULTY)
  difficulty?: Difficulty;

  @ValidateIf((o: TaskItemDto) => o.action === 'create' || o.action === 'update')
  @IsString()
  @MaxLength(500)
  content?: string;

  @ValidateIf((o: TaskItemDto) => o.action === 'create' || o.action === 'update')
  @IsIn(COMPLETION_STATUS)
  completed_status?: CompletionStatus;
}

// ============== 批量保存某天全部任务 ==============
// 前端点"确定"时调用 PUT /daily-tasks/batch，一次保存当天所有任务
export class SaveDailyTasksDto {
    
  @IsDateString()
  task_date: string;

  @IsArray()
  @ValidateNested({ each: true }) // 对数组里每个元素都做校验
  @Type(() => TaskItemDto)        // 关键：告诉 class-transformer 把普通对象转成 TaskItemDto 实例
  data: TaskItemDto[];            // 否则嵌套校验不会生效
}
