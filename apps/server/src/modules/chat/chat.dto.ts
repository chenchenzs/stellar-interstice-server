import { IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class ChatDto {
  @IsString()
  @MinLength(1, { message: '消息内容不能为空' })
  @MaxLength(2000, { message: '消息内容不能超过 2000 字' })
  message: string;

  // 会话 ID（即 LangGraph 的 thread_id），来自创建会话接口的返回
  // 三个校验统一返回同一句模糊提示，不向外暴露字段类型与取值边界
  @IsInt({ message: '会话 ID 无效，请重新选择对话' })
  @Min(1, { message: '会话 ID 无效，请重新选择对话' })
  @Max(Number.MAX_SAFE_INTEGER, { message: '会话 ID 无效，请重新选择对话' })
  threadId: number;
}

// 创建对话窗口：标题可选，不传用默认值
export class CreateSessionDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  title?: string;
}

// 历史消息游标分页：before=已加载消息中最老一条的 id，不传表示首屏（拿最新一页）
export class ListMessagesDto {
  @IsOptional()
  @IsInt({ message: '分页参数无效' })
  @Min(1, { message: '分页参数无效' })
  @Max(Number.MAX_SAFE_INTEGER, { message: '分页参数无效' })
  before?: number;

  @IsOptional()
  @IsInt({ message: '分页参数无效' })
  @Min(1, { message: '分页参数无效' })
  @Max(50, { message: '每页最多 50 条' })
  limit?: number;
}