import { applyDecorators } from '@nestjs/common';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsStrongPassword,
  MaxLength,
} from 'class-validator';

function IsValidPassword(): PropertyDecorator {
  return applyDecorators(
    IsString({ message: 'Password must be a string' }),
    MaxLength(128, { message: 'Password must be at most 128 characters long' }),
    IsStrongPassword(
      {
        minLength: 12,
        minLowercase: 1,
        minUppercase: 1,
        minNumbers: 1,
        minSymbols: 1,
      },
      {
        message:
          'Password must be at least 12 characters and include uppercase, lowercase, number, and symbol',
      },
    ),
  );
}

export function IsOptionalPassword(): PropertyDecorator {
  return applyDecorators(IsOptional(), IsValidPassword());
}

export function IsRequiredPassword(): PropertyDecorator {
  return applyDecorators(
    IsNotEmpty({ message: 'Password is required' }),
    IsValidPassword(),
  );
}
