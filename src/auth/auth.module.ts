import { Module } from '@nestjs/common';
import { RedisService } from '../infra/redis/redis.service';
import { AuthController } from './auth.controller';
import { UserModule } from '../user/user.module';
import { AuthService } from './auth.service';
import {
  LocalStrategy,
  GoogleStrategy,
  LineStrategy,
  FacebookStrategy,
} from './strategies';
import { CryptoModule } from '../common/crypto/crypto.module';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule } from '@nestjs/config';
import { OAuthStateStore } from './oauth-state.store';
import { MailModule } from '../mail/mail/mail.module';

@Module({
  imports: [
    ConfigModule,
    UserModule,
    CryptoModule,
    JwtModule.register({}),
    MailModule,
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    LocalStrategy,
    GoogleStrategy,
    LineStrategy,
    OAuthStateStore,
    RedisService,
    FacebookStrategy,
  ],
})
export class AuthModule {}
