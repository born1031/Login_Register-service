import { IsOptional } from 'class-validator';
import { IsPositiveInteger } from '../validators';

export class PaginationDto {
  @IsOptional()
  @IsPositiveInteger()
  limit?: number;

  @IsOptional()
  @IsPositiveInteger()
  page?: number;
}
