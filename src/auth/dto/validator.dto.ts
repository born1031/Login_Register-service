import { OmitType, PartialType } from '@nestjs/mapped-types';
import { CreateUserDto } from '../../user/dto';

export class UserValidatorDto extends PartialType(
  OmitType(CreateUserDto, ['phone', 'name', 'avatar'] as const),
) {}
