import { IsOptional, IsString, IsInt, IsBoolean, Min, Max } from 'class-validator';

export class AdminUsersQueryDto {
  @IsOptional()
  @IsString()
  username?: string; // 用户名模糊搜索

  @IsOptional()
  @IsString()
  role?: string; // 按角色筛选

  @IsOptional()
  @IsInt()
  @Min(1)
  pageNum: number = 1;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(500)
  pageSize: number = 10;
}

export class UpdateUserStatusDto {
  @IsBoolean()
  isActive: boolean; // true 启用 / false 禁用
}

export class AdminUserRow {
  id: string;
  username: string;
  email: string | null;
  role: string;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}