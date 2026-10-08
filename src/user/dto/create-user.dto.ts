import {
  IsArray,
  IsDate,
  IsEmail,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsPhoneNumber,
  IsString,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { IsOptionalPassword } from '../../common/validators/password.decorator';

export class ThirdPartyRawDataDto {
  /**
   * Third-party provider name
   * @example "google"
   */
  @IsString()
  @IsNotEmpty()
  name!: string;

  /**
   * User id on the third-party provider
   * @example "12345"
   */
  @IsString()
  @IsNotEmpty()
  providerUserId!: string;

  /**
   * Raw profile returned by the provider
   */
  @IsOptional()
  @IsObject()
  profile?: Record<string, unknown>;

  /**
   * Time the provider was linked
   */
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  linkedAt?: Date;
}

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
  @IsOptionalPassword()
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
   * @example [{ name: "google", providerUserId: "12345" }]
   */
  @IsOptional()
  @IsArray({ message: 'ThirdPartyRawData must be an array' })
  @ValidateNested({ each: true })
  @Type(() => ThirdPartyRawDataDto)
  thirdPartyRawData?: ThirdPartyRawDataDto[];
}
