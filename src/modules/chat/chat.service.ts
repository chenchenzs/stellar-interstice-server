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

// yuki 返回的数据形状：{ "content": "...", "intent": "chat", "nodes": [...], ... }
export interface YukiChatResult {
  content: string;
}

// 会话元数据行（pg 驱动默认把 BIGINT 解析为 string）
export interface ChatSessionRow {
  id: string;
  user_id: string;
  title: string;
  created_at: Date;
  updated_at: Date;
}

// 历史消息
export interface ChatMessageRow {
  id: string;
  session_id: string;
  role: 'user' | 'ai';
  content: string;
  created_at: Date;
}


// 游标分页结果：nextCursor 是本页最老消息的 id，作为下一次请求的 before
export interface PaginatedMessages {
  list: ChatMessageRow[];
  hasMore: boolean;
  nextCursor: string | null;
}



const CHAT_TIMEOUT_MS = 30_000;
const DEFAULT_PAGE_SIZE = 10;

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


  // 一轮对话成对落库：user + ai 两条消息与会话 updated_at 在同一事务里提交，
  // 任何一步失败都 ROLLBACK，不会出现“只有用户消息没有回复”的残缺记录
  private async saveMessageTurn(
    threadId: number,
    userMessage: string,
    aiReply: string,
  ): Promise<void> {
    const client = await this.db.getClient();
    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO chat_messages (session_id, role, content)
         VALUES ($1, 'user', $2)`,
        [threadId, userMessage],
      );
      await client.query(
        `INSERT INTO chat_messages (session_id, role, content)
         VALUES ($1, 'ai', $2)`,
        [threadId, aiReply],
      );
      // 联动刷新会话时间，列表的 updated_at 排序才有意义
      await client.query(
        'UPDATE chat_sessions SET updated_at = NOW() WHERE id = $1',
        [threadId],
      );
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      this.logger.error(`聊天记录落库失败: ${err}`);
    } finally {
      client.release(); // 连接必须归还连接池，否则池会被耗尽
    }
  }


  async chat(dto: ChatDto, userId: string): Promise<YukiChatResult> {
    // 校验会话存在、属于当前用户且未被删除：查不到统一 404，不暴露会话是否存在（防越权）
    const existed = await this.db.query(
      'SELECT id FROM chat_sessions WHERE id = $1 AND user_id = $2 AND is_deleted = FALSE',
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
      // 运行时校验：as 断言不做运行时检查，yuki 字段漂移或空回复时直接 502，
      // 避免 undefined 被 pg 绑定成 NULL 触发非空约束、静默丢一条历史记录
      if (typeof result.content !== 'string' || result.content.length === 0) {
        throw new BadGatewayException('聊天服务响应异常，请稍后再试');
      }
      await this.saveMessageTurn(dto.threadId, dto.message, result.content);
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

  // 游标分页拉历史：先做归属校验防水平越权；不传 before 拿最新一页，
  // 传 before 则取“比该 id 更老”的一页。SQL 按 DESC 取页，返回前 reverse 成时间正序
  async listMessages(
    threadId: number,
    userId: string,
    before?: number,
    limit: number = DEFAULT_PAGE_SIZE,
  ): Promise<PaginatedMessages> {
    const existed = await this.db.query(
      'SELECT id FROM chat_sessions WHERE id = $1 AND user_id = $2 AND is_deleted = FALSE',
      [threadId, userId],
    );
    if (existed.rowCount === 0) {
      throw new NotFoundException('会话不存在');
    }
    // 多查 1 条：拿到 limit+1 条说明还有更早的消息，避免额外 COUNT 查询
    const res = await this.db.query<ChatMessageRow>(
      `SELECT id, session_id, role, content, created_at
       FROM chat_messages 
       WHERE session_id = $1 AND ($2::bigint IS NULL OR id < $2)
       ORDER BY id DESC
       LIMIT $3`,
      [threadId, before ?? null, limit + 1],
    );

    const hasMore = res.rows.length > limit;
    // 截掉多查的那 1 条，再反转为时间正序，前端可直接渲染
    const list = res.rows.slice(0, limit).reverse();
    // 本页最老消息的 id（reverse 后的第一条）即下一页游标
    const nextCursor = list.length > 0 ? list[0].id : null;
    return { list, hasMore, nextCursor };
  }

  // 创建会话：数据库自增 id 即 thread_id，前端拿它发起后续聊天
  async createSession(userId: string, dto: CreateSessionDto): Promise<ChatSessionRow> {
    const title = dto.title?.trim() || '新对话';
    const res = await this.db.query<ChatSessionRow>(
      `INSERT INTO chat_sessions (user_id, title)
       VALUES ($1, $2)
       RETURNING id, user_id, title, created_at, updated_at`,
      [userId, title],
    );
    return res.rows[0];
  }

  // 当前用户的会话列表（永远带 user_id 过滤 + 排除已逻辑删除，按最近发言倒序）
  async listSessions(userId: string): Promise<ChatSessionRow[]> {
    const res = await this.db.query<ChatSessionRow>(
      `SELECT id, title, created_at, updated_at
       FROM chat_sessions
       WHERE user_id = $1 AND is_deleted = FALSE
       ORDER BY updated_at DESC, id DESC`,
      [userId],
    );
    return res.rows;
  }

  // 逻辑删除：只置 is_deleted 标记不物理删行；SQL 带 user_id 过滤防越权，
  // 已删除/不存在/不属于自己都匹配不到，统一 404
  async deleteSession(threadId: number, userId: string): Promise<void> {
    const res = await this.db.query(
      `UPDATE chat_sessions
       SET is_deleted = TRUE
       WHERE id = $1 AND user_id = $2 AND is_deleted = FALSE`,
      [threadId, userId],
    );
    if (res.rowCount === 0) {
      throw new NotFoundException('会话不存在');
    }
  }
}