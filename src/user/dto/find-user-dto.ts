import { PartialType, OmitType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
import { IsOptional, IsString, ValidateNested } from 'class-validator';
import { UpdateUserDto } from './update-user.dto';

export class FindThirdPartyRawDataDto {
  /**
   * Third-party provider name
   * @example "google"
   */
  @IsOptional()
  @IsString()
  name?: string;

  /**
   * User id on the third-party provider
   * @example "12345"
   */
  @IsOptional()
  @IsString()
  providerUserId?: string;
}

export class FindUserDto extends PartialType(
  OmitType(UpdateUserDto, ['avatar', 'thirdPartyRawData']),
) {
  @IsOptional()
  @IsString()
  userId?: string;

  /**
   * Match users having a third-party entry with all given fields
   * @example { name: "google", providerUserId: "12345" }
   */
  @IsOptional()
  @ValidateNested()
  @Type(() => FindThirdPartyRawDataDto)
  thirdPartyRawData?: FindThirdPartyRawDataDto;
}
