import { SchemaFactory } from '@nestjs/mongoose';
import { User } from '../../user/entities';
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
    // Never serialize the password hash into API responses. Login reads it
    // through UserService.findOneWithPassword, which skips this transform.
    delete ret.password;
    delete ret._id;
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
