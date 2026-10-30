import { PickType } from '@nestjs/mapped-types';
import { CreateUserDto } from '../../user/dto';

export class ResendVerificationDto extends PickType(CreateUserDto, [
  'email',
] as const) {}
