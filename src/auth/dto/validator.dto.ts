import { PickType } from '@nestjs/mapped-types';
import { FindUserDto } from '../../user/dto';

export class UserValidatorDto extends PickType(FindUserDto, [
  'email',
  'password',
  'thirdPartyRawData',
] as const) {}
