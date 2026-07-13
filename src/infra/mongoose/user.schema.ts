import { SchemaFactory } from '@nestjs/mongoose';
import { User } from '../..//user/entities/user.entity';
import { HydratedDocument } from 'mongoose';

export type UserDocument = HydratedDocument<User>;
export const UserSchema = SchemaFactory.createForClass(User);

UserSchema.set('toJSON', {
  virtuals: false,
  versionKey: false,
  transform: (
    _doc,
    ret: User & {
      _id?: unknown;
      password?: unknown;
      createdAt?: unknown;
      updatedAt?: unknown;
    },
  ) => {
    delete ret._id;
    delete ret.password;
    delete ret.createdAt;
    delete ret.updatedAt;

    return ret;
  },
});

// Keep phone-related state consistent for document saves and creates.
UserSchema.pre('validate', function (next) {
  if (!this.phone) {
    this.isPhoneVerified = undefined;
  } else if (typeof this.isPhoneVerified === 'undefined') {
    this.isPhoneVerified = false;
  }

  next();
});
