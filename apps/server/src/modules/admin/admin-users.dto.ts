import { IsOptional, IsString, IsInt, IsBoolean, Min, Max } from 'class-validator';
import { Transform } from 'class-transformer';

export class AdminUsersQueryDto {
  @IsOptional()
  @IsString()
  username?: string; // 用户名模糊搜索

  @IsOptional()
  @IsString()
  email?: string; // 邮箱模糊搜索

  @IsOptional()
  @IsString()
  role?: string; // 按角色筛选

  @IsOptional()
  @Transform(({ value }) => {
    if (value === '1') return true;
    if (value === '0') return false;
    return value; // 非法值原样保留，交给下面的 @IsBoolean 拦成 400
  })
  is_active?: boolean; // 按启用状态筛选：true 启用 / false 禁用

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
  is_active: boolean; // true 启用 / false 禁用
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