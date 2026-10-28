import {
  BadGatewayException,
  Injectable,
  Logger,
  NotFoundException,
  RequestTimeoutException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ChatDto, CreateSessionDto } from './chat.dto.js';
import { DatabaseService } from '../database/database.service.js';

// yuki 返回的数据形状：{ "reply": "【闲聊】你说的是：你好" }
export interface YukiChatResult {
  reply: string;
}

// 会话元数据行（pg 驱动默认把 BIGINT 解析为 string）
export interface ChatSessionRow {
  id: string;
  user_id: string;
  title: string;
  created_at: Date;
  updated_at: Date;
}

const CHAT_TIMEOUT_MS = 30_000;

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);
  private readonly baseUrl: string;

  // ConfigService 由全局 ConfigModule 提供，注入即可读环境变量
 constructor(
    private readonly configService: ConfigService,
    private readonly db: DatabaseService,
  ) {
    // ?? 是默认值兜底；replace 去掉末尾斜杠，防止拼出 ...3034//yuki/chat
    this.baseUrl = (
      this.configService.get<string>('YUKI_API_BASE_URL') ??
      'http://127.0.0.1:3034'
    ).replace(/\/+$/, '');
  }

  async chat(dto: ChatDto, userId: string): Promise<YukiChatResult> {
    // 校验会话存在且属于当前用户：查不到统一 404，不暴露会话是否存在（防越权）
    const existed = await this.db.query(
      'SELECT id FROM chat_sessions WHERE id = $1 AND user_id = $2',
      [dto.threadId, userId],
    );
    if (existed.rowCount === 0) {
      throw new NotFoundException('会话不存在');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CHAT_TIMEOUT_MS);

    try {
      const res = await fetch(`${this.baseUrl}/yuki/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
         // thread_id 传给 LangGraph 作为 Checkpointer 的记忆隔离键（BIGSERIAL 转字符串）
        body: JSON.stringify({
          message: dto.message,
          thread_id: String(dto.threadId),
        }),
        signal: controller.signal,
      });

      // yuki 返回了错误状态码（4xx/5xx）
      if (!res.ok) {
        const detail = await res.text().catch(() => '');
        // 原始错误只记日志，不暴露给前端
        this.logger.error(`yuki 响应异常: ${res.status} ${detail}`);
        throw new BadGatewayException('聊天服务响应异常，请稍后再试');
      }

      const result = (await res.json()) as YukiChatResult;
      // 聊天成功后刷新会话时间，让列表按最近发言排序；失败只记日志，不影响主结果
      try {
        await this.db.query(
          'UPDATE chat_sessions SET updated_at = NOW() WHERE id = $1',
          [dto.threadId],
        );
      } catch (err) {
        this.logger.error(`刷新会话时间失败: ${err}`);
      }
      return result;
    } catch (err) {
      // 自己刚抛的 BadGateway 要原样透传，不能被下面的网络错误分支吞掉
      if (err instanceof BadGatewayException) throw err;
      // abort 触发 = 超时
      if (err instanceof Error && err.name === 'AbortError') {
        throw new RequestTimeoutException('聊天服务响应超时，请稍后再试');
      }
      // yuki 没启动 / 端口不对 / 网络不通都走这里
      this.logger.error(`调用 yuki 失败: ${err}`);
      throw new BadGatewayException('聊天服务暂时不可用');
    } finally {
      clearTimeout(timer); // 无论成功失败都清掉定时器
    }
  }

  
  // 创建会话：数据库自增 id 即 thread_id，前端拿它发起后续聊天
  async createSession(userId: string, dto: CreateSessionDto): Promise<ChatSessionRow> {
    const title = dto.title?.trim() || '新对话';
    const res = await this.db.query<ChatSessionRow>(
      `INSERT INTO chat_sessions (user_id, title)
       VALUES ($1, $2)
       RETURNING *`,
      [userId, title],
    );
    return res.rows[0];
  }


  // 当前用户的会话列表（永远带 user_id 过滤，按最近发言倒序）
  async listSessions(userId: string): Promise<ChatSessionRow[]> {
    const res = await this.db.query<ChatSessionRow>(
      `SELECT id, title, created_at, updated_at
       FROM chat_sessions
       WHERE user_id = $1
       ORDER BY updated_at DESC, id DESC`,
      [userId],
    );
    return res.rows;
  }

    // 删除会话：SQL 带 user_id 过滤防越权；删不到（不存在或不属于自己）统一 404
  async deleteSession(threadId: number, userId: string): Promise<void> {
    const res = await this.db.query(
      'DELETE FROM chat_sessions WHERE id = $1 AND user_id = $2',
      [threadId, userId],
    );
    if (res.rowCount === 0) {
      throw new NotFoundException('会话不存在');
    }
  }
}