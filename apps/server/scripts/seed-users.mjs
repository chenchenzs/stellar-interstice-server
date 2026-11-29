/**
 * users 表假数据种子脚本（可重复执行）
 * 运行：npm run seed:users
 *
 * 设计要点：
 * 1. 密码哈希与 auth.service.ts 保持一致：bcryptjs.hash(pwd, 10)，不手写哈希值
 * 2. 只 INSERT，绝不 TRUNCATE/DELETE，不影响已有账号（包括 admin）
 * 3. 执行前先查已存在的 username/email 并跳过，重复运行幂等
 * 4. 假账号统一 role='user'，不造 admin（admin 在管理列表被固定排除，造了也看不到）
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import bcrypt from 'bcryptjs';

const { Pool } = pg;

// 独立脚本没有 Nest 的 ConfigModule，手动解析 .env；已存在的环境变量优先（不覆盖）
function loadEnv() {
  const envPath = join(dirname(fileURLToPath(import.meta.url)), '..', '.env');
  const content = readFileSync(envPath, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const matched = line.match(/^\s*([A-Za-z_]\w*)\s*=\s*(.*?)\s*$/);
    if (matched && process.env[matched[1]] === undefined) {
      process.env[matched[1]] = matched[2];
    }
  }
}

loadEnv();

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

// 所有假账号共用一个密码，方便登录测试
const SHARED_PASSWORD = 'Demo@123456';
const TOTAL = 20;

// 邮箱域名轮换，部分账号故意不给邮箱（email 列可空，顺便测试 NULL 场景）
const DOMAINS = ['qq.com', '163.com', 'gmail.com', 'outlook.com'];
const FAMILY_NAMES = ['林', '陈', '苏', '叶', '周', '顾', '沈', '江'];
const GIVEN_NAMES = ['晚晴', '默', '星河', '知夏', '屿', '念安', '亦辰', '听雨', '怀瑾', '一诺'];

function buildCandidates() {
  const list = [];
  for (let i = 1; i <= TOTAL; i += 1) {
    const seq = String(i).padStart(2, '0');
    const nickname =
      FAMILY_NAMES[i % FAMILY_NAMES.length] +
      GIVEN_NAMES[i % GIVEN_NAMES.length];

    // created_at：最近 90 天内随机；updated_at 在 created_at 之后、不超过当前时间
    const createdAt = new Date(
      Date.now() - Math.floor(Math.random() * 90 * 24 * 60 * 60 * 1000),
    );
    const updatedAt = new Date(
      Math.min(Date.now(), createdAt.getTime() + Math.floor(Math.random() * 10 * 24 * 60 * 60 * 1000)),
    );

    list.push({
      username: `demo${seq}`,
      // 每 5 个留一个 NULL 邮箱
      email: i % 5 === 0 ? null : `demo${seq}@${DOMAINS[i % DOMAINS.length]}`,
      role: 'user',
      // 约 1/4 设为禁用，方便验证管理后台 is_active=false 筛选
      is_active: i % 4 !== 0,
      created_at: createdAt,
      updated_at: updatedAt,
      nickname,
    });
  }
  return list;
}

async function main() {
  const candidates = buildCandidates();

  // ① 先查重：已存在的 username 或 email 全部排除，保证可重复执行
  const existing = await pool.query(
    `SELECT username, email FROM users
     WHERE username = ANY($1) OR email = ANY($2)`,
    [
      candidates.map((u) => u.username),
      candidates.map((u) => u.email).filter(Boolean),
    ],
  );
  const takenNames = new Set(existing.rows.map((r) => r.username));
  const takenEmails = new Set(
    existing.rows.map((r) => r.email).filter(Boolean),
  );
  const fresh = candidates.filter(
    (u) => !takenNames.has(u.username) && !(u.email && takenEmails.has(u.email)),
  );

  if (fresh.length === 0) {
    console.log('所有假账号都已存在，本次无需插入。');
    await pool.end();
    return;
  }

  // ② 密码只哈希一次，20 条共用同一个哈希值（bcrypt 自带盐，哈希结果互不影响）
  const passwordHash = await bcrypt.hash(SHARED_PASSWORD, 10);

  // ③ 事务内批量插入，失败整体回滚，不留半成品数据
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const u of fresh) {
      await client.query(
        `INSERT INTO users
           (username, password_hash, email, role, is_active, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          u.username,
          passwordHash,
          u.email,
          u.role,
          u.is_active,
          u.created_at,
          u.updated_at,
        ],
      );
    }
    await client.query('COMMIT');
    console.log(`插入成功 ${fresh.length} 条，跳过已存在 ${candidates.length - fresh.length} 条`);
    console.log(`登录密码统一为：${SHARED_PASSWORD}`);
    console.log('样例数据：');
    for (const u of fresh.slice(0, 5)) {
      console.log(
        `  ${u.username} | ${u.email ?? '(无邮箱)'} | ${u.is_active ? '启用' : '禁用'} | ${u.nickname}`,
      );
    }
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('种子数据写入失败：', err);
  process.exitCode = 1;
});
