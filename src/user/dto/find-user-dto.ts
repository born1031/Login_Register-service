import { PartialType, OmitType } from '@nestjs/mapped-types';
import { User } from '../entities';

export class FindUserDto extends PartialType(OmitType(User, ['avatar'])) {}
