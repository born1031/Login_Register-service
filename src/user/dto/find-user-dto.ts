import { PartialType, OmitType } from '@nestjs/mapped-types';
import { UpdateUserDto } from './update-user.dto';
import { IsOptional, IsString } from 'class-validator';

export class FindUserDto extends PartialType(
  OmitType(UpdateUserDto, ['avatar']),
) {
  @IsOptional()
  @IsString()
  userId?: string;
}
