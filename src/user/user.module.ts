import { Module } from '@nestjs/common';
import { JwtGuard } from '../common/guards';
import { MongooseModule } from '@nestjs/mongoose';
import { UserService } from './user.service';
import { UserController } from './user.controller';
import { UserSchema } from '../infra/mongoose/user.schema';
import { User } from './entities';
import { JwtService } from '@nestjs/jwt';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: User.name, schema: UserSchema }]),
  ],
  controllers: [UserController],
  providers: [UserService, JwtGuard, JwtService],
  exports: [UserService],
})
export class UserModule {}
