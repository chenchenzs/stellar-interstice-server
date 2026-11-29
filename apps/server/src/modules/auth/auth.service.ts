import { ConflictException, ForbiddenException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { compare, hash } from 'bcryptjs';
import { DatabaseService } from '../database/database.service.js';
import { LoginDto, RegisterDto } from './auth.dto.js';
import { REDIS_CLIENT } from '../redis/redis.constants.js';
import { Redis } from 'ioredis';
import { randomBytes } from 'node:crypto';

export interface UserRow {
  // BIGINT 在 pg 里默认以字符串返回，写成 number 会与运行时不符
  id: string;
  username: string;
  password_hash: string;
  role: string;
  is_active: boolean;
}

// 临时写死的邀请码；后续换成 invite_codes 表随机生成 + 使用后注销
const REGISTER_CODE = '88888888';

@Injectable()
export class AuthService {
  constructor(
    private readonly db: DatabaseService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) { }

  // 单独抽成方法：以后换成"查 invite_codes 表 → 校验有效期 → 注销"只改这里
  private async verifyRegisterCode(code: string): Promise<void> {
    if (code !== REGISTER_CODE) {
      throw new ForbiddenException('邀请码无效');
    }
  }

  async register(dto: RegisterDto) {
    // ① 先校验邀请码：不通过直接拒绝，后面的查重/哈希一律不执行
    await this.verifyRegisterCode(dto.registerCode);

    // ② 查重
    const existed = await this.db.query<Pick<UserRow, 'id'>>(
      'SELECT id FROM users WHERE username = $1',
      [dto.username],
    );
    if ((existed.rowCount ?? 0) > 0) {
      throw new ConflictException('用户名已存在');
    }

    // ③ 哈希密码
    const passwordHash = await hash(dto.password, 10);
    // ④ 写入并取回
    try {
      const created = await this.db.query<Pick<UserRow, 'id' | 'username' | 'role'>>(
        `INSERT INTO users (username, password_hash, email)
         VALUES ($1, $2, $3)
         RETURNING id, username, role`,
        [dto.username, passwordHash, dto.email ?? null],
      );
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
    // ① 查用户（password_hash 必须查出来给 compare 用，但绝不会返回给前端）
    const found = await this.db.query<UserRow>(
      'SELECT id, username, password_hash, role, is_active FROM users WHERE username = $1',
      [dto.username],
    );
    const user = found.rows[0];
    // ② 用户不存在 / 密码错误 → 统一 401（不暴露账号是否存在）
    if (!user) {
      throw new UnauthorizedException('用户名或密码错误');
    }
    const passwordOk = await compare(dto.password, user.password_hash);
    if (!passwordOk) {
      throw new UnauthorizedException('用户名或密码错误');
    }
    // ③ 密码正确但账号已被禁用 → 403，给前端明确的可识别信号
    if (!user.is_active) {
      throw new ForbiddenException('账号已被禁用，请联系管理员');
    }
    // ④ 单点登录：删掉这个用户的旧会话
    const oldToken = await this.redis.get(`user:token:${user.id}`);
    if (oldToken) {
      await this.redis.del(`sess:${oldToken}`);
    }

    // ⑤ 生成 opaque token，会话写入 Redis，7 天自动过期 
    const ttl = 7 * 24 * 60 * 60; // 秒 
    const token = randomBytes(32).toString('hex');
    await this.redis.set(`user:token:${user.id}`, token, 'EX', ttl);
    await this.redis.set(
      `sess:${token}`,
      JSON.stringify({ userId: user.id, username: user.username, role: user.role }),
      'EX',
      ttl,
    );
    // ⑥ 返回 token + 用户信息 
    return {
      token, user: { id: user.id, username: user.username, role: user.role },
    };
  }

  async logout(token: string, userId: string) {
    // ① 删除会话本体（删完这个 token 立刻失效）
    await this.redis.del(`sess:${token}`);
    // ② 删除反向索引
    await this.redis.del(`user:token:${userId}`);
  }
}
