import { Module } from '@nestjs/common';
import { RedisService } from '../infra/redis/redis.service';
import { AuthController } from './auth.controller';
import { UserModule } from '../user/user.module';
import { AuthService } from './auth.service';
import { LocalStrategy } from './strategies';
import { CryptoModule } from '../common/crypto/crypto.module';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule } from '@nestjs/config';
import { GoogleStrategy } from './strategies/google';
import { OAuthStateStore } from './oauth-state.store';

@Module({
  imports: [ConfigModule, UserModule, CryptoModule, JwtModule.register({})],
  controllers: [AuthController],
  providers: [
    AuthService,
    LocalStrategy,
    GoogleStrategy,
    OAuthStateStore,
    RedisService,
  ],
})
export class AuthModule {}
