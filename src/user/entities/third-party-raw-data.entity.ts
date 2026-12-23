import { Prop, Schema } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type ThirdPartyRawDataDocument = HydratedDocument<ThirdPartyRawData>;

@Schema({ _id: false, versionKey: false, timestamps: false })
export class ThirdPartyRawData {
  @Prop({ required: true, trim: true, lowercase: true })
  name!: string;

  @Prop({ required: true, trim: true })
  providerUserId!: string;

  @Prop({ type: Object, default: {} })
  profile!: Record<string, unknown>;

  @Prop({ default: Date.now })
  linkedAt!: Date;
}
