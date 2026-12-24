import { IntersectionType } from '@nestjs/swagger';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { FindUserDto } from './find-user-dto';

// Request body of POST /user: search filters plus pagination.
export class FindUserQueryDto extends IntersectionType(
  FindUserDto,
  PaginationDto,
) {}
