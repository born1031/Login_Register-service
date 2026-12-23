import { applyDecorators } from '@nestjs/common';
import { IsInt, Min } from 'class-validator';

export function IsPositiveInteger(): PropertyDecorator {
  return applyDecorators(
    IsInt({ message: '$property must be an integer' }),
    Min(1, { message: '$property must be a positive integer' }),
  );
}
