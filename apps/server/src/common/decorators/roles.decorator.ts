import { SetMetadata } from "@nestjs/common";

export const ROLES_KEY = 'roles';

// 用法：@Roles('admin')，把允许的角色标记到路由上
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);