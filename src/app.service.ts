import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { appConfig } from './configs';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Message } from './infra/message.schema';
import { RedisService } from './redis/redis.service';
import Redis from 'ioredis/built/Redis';

@Injectable()
export class AppService {
  constructor(
    @Inject(appConfig.KEY)
    private readonly config: ConfigType<typeof appConfig>,
    @InjectModel(Message.name)
    private readonly messageModel: Model<Message>,
    private readonly redisService: RedisService,
  ) {}

  getHello(): string {
    const redisClient: Redis = this.redisService.getClient();
    void redisClient.set('hello', 'world', 'EX', 10);

    return `Hello World! this server is running at port ${this.config.port}`;
  }

  async createHelloMessage(
    message: string,
  ): Promise<{ id: string; message: string }> {
    const created = await this.messageModel.create({ message });

    return {
      id: created._id.toString(),
      message: created.message,
    };
  }
}
