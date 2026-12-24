import { Prop, Schema } from '@nestjs/mongoose';
import { ApiHideProperty } from '@nestjs/swagger';
import { ThirdPartyRawData } from './third-party-raw-data.entity';

@Schema({ timestamps: true, collection: 'users' })
export class User {
  @Prop({
    required: true,
    trim: true,
    unique: true,
    default: function (this: { _id?: { toString: () => string } }): string {
      return `user-${Buffer.from(this._id?.toString() ?? new Date().getTime().toString()).toString('base64')}`;
    },
  })
  userId!: string;

  @Prop({ required: true, trim: true, unique: true })
  email!: string;

  @Prop({ default: false })
  isEmailVerified?: boolean;

  // Argon2 hash, never documented in Swagger
  @ApiHideProperty()
  @Prop()
  password?: string;

  @Prop()
  phone?: string;

  @Prop()
  isPhoneVerified?: boolean;

  @Prop()
  name?: string;

  @Prop()
  avatar?: string;

  @Prop({
    type: [ThirdPartyRawData],
    default: [],
  })
  thirdPartyRawData?: ThirdPartyRawData[]; // Notice: not allow to content duplicate third party provider.
}
