import { Inject, Injectable, OnModuleDestroy } from "@nestjs/common";
import { Pool,PoolClient, QueryResult, QueryResultRow } from "pg";
import { PG_POOL } from "./database.constants.js";

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[],
  ): Promise<QueryResult<T>> {
    return this.pool.query<T>(text, params);
  }
  
  // 获取一个数据库连接，用于手动控制事务（BEGIN/COMMIT/ROLLBACK）
  // 用完必须调用 client.release() 释放回连接池
  getClient(): Promise<PoolClient> {
    return this.pool.connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}
