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

  /**
   * @param key key of the redis key
   * @param value value of the redis key
   * @param ttlSeconds time to live in seconds, optional
   * @returns Promise resolving to 'OK' if successful, or null if failed
   */
  set(key: string, value: string, ttlSeconds?: number): Promise<'OK' | null> {
    if (ttlSeconds) {
      return this.redisClient.set(key, value, 'EX', ttlSeconds);
    }

    return this.redisClient.set(key, value);
  }

  /**
   * @param key key of the redis key
   * @returns Promise resolving to the value of the redis key, or null if the key does not exist
   */
  get(key: string): Promise<string | null> {
    return this.redisClient.get(key);
  }

  /**
   * @param key key of the redis key to delete
   * @returns Promise resolving to the number of keys deleted
   */
  delete(key: string): Promise<number> {
    return this.redisClient.del(key);
  }

  /**
   * @param key key of the redis key to check
   * @returns Promise resolving to 1 if the key exists, 0 if it does not
   */
  exists(key: string): Promise<number> {
    return this.redisClient.exists(key);
  }
}
