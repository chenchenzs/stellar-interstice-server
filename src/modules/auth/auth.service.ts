import { ConflictException, Injectable } from '@nestjs/common';
import { hash } from 'bcryptjs';
import { DatabaseService } from '../database/database.service.js';
import { LoginDto, RegisterDto } from './auth.dto.js';

export interface UserRow {
  // BIGINT 在 pg 里默认以字符串返回，写成 number 会与运行时不符
  id: string;
  username: string;
  password_hash: string;
  role: string;
  is_active: boolean;
}

@Injectable()
export class AuthService {
  constructor(private readonly db: DatabaseService) {}

  async register(dto: RegisterDto) {
    // ① 查重
    const existed = await this.db.query<Pick<UserRow, 'id'>>(
      'SELECT id FROM users WHERE username = $1',
      [dto.username],
    );
    console.log('existed~~', existed);
    if (existed.rowCount ?? 0 > 0) {
      throw new ConflictException('用户名已存在');
    }

    // ② 哈希密码
    const passwordHash = await hash(dto.password, 10);
    console.log('passwordHash~~', passwordHash);
    // ③ 写入并取回
    try {
      const created = await this.db.query<Pick<UserRow, 'id' | 'username' | 'role'>>(
        `INSERT INTO users (username, password_hash, email)
         VALUES ($1, $2, $3)
         RETURNING id, username, role`,
        [dto.username, passwordHash, dto.email ?? null],
      );
      console.log('created~~', created);
      
      // ④ 只返回可对外暴露的字段
      return created.rows[0];
    } catch (err) {
      // email 唯一约束冲突（SQLSTATE 23505）翻译成 409，而不是 500
      const pgErr = err as { code?: string; constraint?: string };
      if (pgErr.code === '23505' && pgErr.constraint === 'users_email_key') {
        throw new ConflictException('邮箱已被注册');
      }
      throw err;
    }
  }

  async login(dto: LoginDto) {
    console.log('logininnner~~', dto);
    return 'hello login'
    // 1. 查重 -> 不存在就 throw new NotFoundException('用户名不存在')
    // 2. 对比密码
    // 3. 返回 { id, username }
   }
}
