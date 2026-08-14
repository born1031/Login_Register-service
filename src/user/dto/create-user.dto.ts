import { IsEmail, IsPhoneNumber, IsString, IsOptional } from 'class-validator';
import { ThirdPartyRawData } from '../entities';
import { IsOptionalPassword } from '../../common/validators/password.decorator';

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
   * @example [{ provider: "google", id: "12345" }]
   */
  @IsOptional()
  @IsString({ message: 'ThirdPartyRawData must be a string' })
  thirdPartyRawData?: ThirdPartyRawData[];
}
