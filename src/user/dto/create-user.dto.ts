import {
  IsEmail,
  IsOptional,
  IsPhoneNumber,
  IsString,
  IsStrongPassword,
  MaxLength,
} from 'class-validator';
import { ThirdPartyRawData } from '../entities/third-party-raw-data.entity';

export class CreateUserDto {
  /**
   * User email address
   * @example "user@example.com"
   */
  @IsEmail({}, { message: 'Invalid email address' })
  email!: string;

  /**
   * User password
   * @example "S3cur3!Passw0rd"
   */
  @IsOptional()
  @IsString({ message: 'Password must be a string' })
  @MaxLength(128, { message: 'Password must be at most 128 characters long' })
  @IsStrongPassword(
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
  )
  password?: string;

  /**
   * User phone number
   * @example "+886912345678 || 0912345678"
   */
  @IsOptional()
  @IsPhoneNumber('TW', { message: 'Invalid phone number' })
  phone?: string;

  /**
   * User full name
   * @example "John Doe"
   */
  @IsOptional()
  @IsString({ message: 'Name must be a string' })
  name?: string;

  /**
   * User avatar URL
   * @example "https://example.com/avatar.jpg"
   */
  @IsOptional()
  @IsString({ message: 'Avatar must be a string' })
  avatar?: string;

  /**
   * Third-party raw data
   * @example [{ provider: "google", id: "12345" }]
   */
  @IsOptional()
  @IsString({ message: 'ThirdPartyRawData must be a string' })
  thirdPartyRawData?: ThirdPartyRawData[];
}
