import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import { REDIS_CLIENT } from './redis.constants.js';

export const redisProviders = [
  {
    provide: REDIS_CLIENT,
    inject: [ConfigService],
    useFactory: (config: ConfigService): Redis => {
      const client = new Redis({
        host: config.get<string>('REDIS_HOST', 'localhost'),
        port: Number(config.get<string>('REDIS_PORT') ?? 6379),
        db: Number(config.get<string>('REDIS_DB') ?? 0),
        maxRetriesPerRequest: 3,
      });

      client.on('error', (err) => {
        console.error('[redis] client error', err);
      });

      return client;
    },
  },
];
