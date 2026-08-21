import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { UserModule } from '../user/user.module';
import { AuthService } from './auth.service';
import { RedisModule } from '../redis/redis.module';
import { LocalStrategy } from './strategies';
import { CryptoModule } from '../crypto/crypto.module';

@Module({
  imports: [UserModule, RedisModule, CryptoModule],
  controllers: [AuthController],
  providers: [AuthService, LocalStrategy],
})
export class AuthModule {}
