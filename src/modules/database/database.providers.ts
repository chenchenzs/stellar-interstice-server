import { ConfigService } from "@nestjs/config";
import { Pool } from "pg";
import { PG_POOL } from "./database.constants.js";

export const databaseProviders = [
  {
    provide: PG_POOL,
    inject: [ConfigService],
    useFactory: (config: ConfigService): Pool => {
      const pool = new Pool({
        host: config.get<string>("DB_HOST", "localhost"),
        port: Number(config.get<string>("DB_PORT") ?? 5432),
        user: config.get<string>("DB_USER", "postgres"),
        password: config.get<string>("DB_PASSWORD", "postgres"),
        database: config.get<string>("DB_NAME", "stellar"),
        max: 10,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 5_000,
      });

      pool.on("error", (err) => {
        console.error("[pg] idle client error", err);
      });

      return pool;
    },
  },
];
