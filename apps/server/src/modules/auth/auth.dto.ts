import { IsEmail, IsString, IsNotEmpty, IsOptional, Length, Matches, MaxLength, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { trimString } from '@/common/utils/utils.js';

export class RegisterDto {
    @Transform(trimString)
    @IsString({ message: '邀请码必须是字符串' })
    @IsNotEmpty({ message: '邀请码不能为空' })
    registerCode: string;

    @Transform(trimString)
    @IsString({ message: '用户名必须是字符串' })
    @Length(2, 20, { message: '用户名长度需为 2~20 个字符' })
    @Matches(/^[\p{Script=Han}a-zA-Z0-9_]+$/u, { message: '用户名只能包含中文、字母、数字和下划线' })
    username: string;

    @IsString({ message: '密码必须是字符串' })
    @MinLength(6, { message: '密码至少 6 位' })
    @MaxLength(72, { message: '密码不能超过 72 位' })
    @Matches(/[A-Za-z]/, { message: '密码必须包含字母' })
    @Matches(/[0-9]/, { message: '密码必须包含数字' })
    password: string;

    @Transform(({ value }) => {
        if (typeof value !== 'string') return value;
        const trimmed = value.trim().toLowerCase();
        return trimmed === '' ? undefined : trimmed;
    })
    @IsOptional()
    @IsEmail({}, { message: '邮箱格式不正确' })
    @MaxLength(255, { message: '邮箱长度不能超过 255 位' })
    email?: string;
}

export class LoginDto {
    @Transform(trimString)
    @IsString({ message: '用户名必须是字符串' })
    @IsNotEmpty({ message: '用户名不能为空' })
    username: string;

    @IsString({ message: '密码必须是字符串' })
    @IsNotEmpty({ message: '密码不能为空' })
    password: string;
}
