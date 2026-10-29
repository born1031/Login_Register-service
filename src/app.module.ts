import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ConfigModule, ConfigService } from '@nestjs/config';
import {
  appConfig,
  mongodbConfig,
  redisConfig,
  argon2Config,
  jwtConfig,
  googleConfig,
  lineConfig,
} from './configs';
import { MongooseModule } from '@nestjs/mongoose';
import { Message, MessageSchema } from './infra/mongoose';
import { RedisModule } from './infra/redis/redis.module';
import { UserModule } from './user/user.module';
import { AuthModule } from './auth/auth.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [
        appConfig,
        mongodbConfig,
        redisConfig,
        argon2Config,
        jwtConfig,
        googleConfig,
        lineConfig,
      ],
    }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const uri = configService.get<string>('mongoDB.uri');

        if (uri) {
          return {
            uri,
            useNewUrlParser: true,
            useUnifiedTopology: true,
          };
        }

        const host = configService.get<string>('mongoDB.host', 'localhost');
        const port = configService.get<number>('mongoDB.port', 27017);
        const database = configService.get<string>('mongoDB.database');

        return {
          uri: `mongodb://${host}:${port}/${database}`,
        };
      },
    }),
    MongooseModule.forFeature([{ name: Message.name, schema: MessageSchema }]),
    RedisModule,
    UserModule,
    AuthModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
