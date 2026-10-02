import { Module } from '@nestjs/common';
import { RedisService } from '../infra/redis/redis.service';
import { AuthController } from './auth.controller';
import { UserModule } from '../user/user.module';
import { AuthService } from './auth.service';
import { LocalStrategy } from './strategies';
import { CryptoModule } from '../common/crypto/crypto.module';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule } from '@nestjs/config';
@Module({
  imports: [ConfigModule, UserModule, CryptoModule, JwtModule.register({})],
  controllers: [AuthController],
  providers: [AuthService, LocalStrategy, RedisService],
})
export class AuthModule {}
