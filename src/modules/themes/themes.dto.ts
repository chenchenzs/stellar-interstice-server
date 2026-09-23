import { IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateThemeDto {
  @IsString()
  @MaxLength(100)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  background_url: string; // 上传接口返回的 url，如 /uploads/themes/xxx.png

  @IsOptional()
  @IsString()
  @MaxLength(16)
  background_color: string; // hex 颜色，如 #1890ff

  @IsOptional()
  @IsString()
  description?: string;
}

// 编辑时所有字段都可选（前端表单可能只传了部分）
export class UpdateThemeDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  background_url: string;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  background_color: string;

  @IsOptional()
  @IsString()
  description?: string;
}