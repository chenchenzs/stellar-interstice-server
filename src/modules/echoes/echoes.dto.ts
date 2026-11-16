import {
  IsDateString,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

// 新增回声：content 必填，source/remark 选填；长度上限与表结构、前端表单保持一致
export class CreateEchoDto {
  @IsString()
  @IsNotEmpty({ message: '回声内容不能为空' })
  @MaxLength(2000, { message: '回声内容不能超过 2000 个字符' })
  content: string;

  @IsString()
  @IsNotEmpty({ message: '来源不能为空' })
  @MaxLength(200, { message: '来源不能超过 200 个字符' })
  source: string;

  @IsOptional()
  @IsString()
  @MaxLength(300, { message: '备注不能超过 300 个字符' })
  remark?: string;
}

// 编辑回声：所有字段都可选，前端可能只提交改动的字段
// 注意：@IsOptional 下显式传 null 会跳过校验，service 据此实现“清空字段”
export class UpdateEchoDto {
  @IsString()
  @IsNotEmpty({ message: '回声内容不能为空' })
  @MaxLength(2000, { message: '回声内容不能超过 2000 个字符' })
  content?: string;

  @IsString()
  @MaxLength(200, { message: '来源不能超过 200 个字符' })
  source?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300, { message: '备注不能超过 300 个字符' })
  remark?: string;
}

// 列表查询参数：全部可选，不传 = 不加该条件；多个条件之间是 AND 关系
export class ListEchoesDto {
  // 来源：精确匹配（来源是标签性质，如"对话/文章/会议"）
  @IsOptional()
  @IsString()
  @MaxLength(200, { message: '来源不能超过 200 个字符' })
  source?: string;

  // 内容关键字：模糊匹配 content
  @IsOptional()
  @IsString()
  @MaxLength(100, { message: '关键字不能超过 100 个字符' })
  keyword?: string;

  // 日期区间：只收 ISO 日期字符串（YYYY-MM-DD），格式不对直接 400
  @IsOptional()
  @IsDateString({}, { message: '开始日期格式无效' })
  startDate?: string;

  @IsOptional()
  @IsDateString({}, { message: '结束日期格式无效' })
  endDate?: string;
}
