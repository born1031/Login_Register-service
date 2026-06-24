import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private redisClient!: Redis;

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit() {
    const host = this.configService.get<string>('redis.host', 'localhost');
    const port = this.configService.get<number>('redis.port', 6379);
    const password = this.configService.get<string>('redis.password');

    this.redisClient = new Redis({
      host,
      port,
      ...(password ? { password } : {}),
    }).on('error', (err) => {
      console.error('Redis connection error:', err);
    });

    await this.redisClient.ping();
    console.log('Connected to Redis successfully');
  }

  async onModuleDestroy() {
    await this.redisClient.quit();
  }

  getClient(): Redis {
    if (!this.redisClient) {
      throw new Error('Redis client is not initialized');
    }

    return this.redisClient;
  }
}
