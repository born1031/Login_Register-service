import { Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class CryptoService {
  private readonly config: argon2.HashOptions;

  constructor(private readonly configService: ConfigService) {
    this.config = {
      type: argon2.argon2id,
      memoryCost: this.configService.get<number>('argon2.memoryCost'),
      timeCost: this.configService.get<number>('argon2.timeCost'),
      parallelism: this.configService.get<number>('argon2.parallelism'),
    };
  }

  async hashPassword(password: string): Promise<string> {
    return await argon2.hash(password, this.config);
  }

  async verifyPassword(hash: string, password: string): Promise<boolean> {
    return await argon2.verify(hash, password);
  }
}
