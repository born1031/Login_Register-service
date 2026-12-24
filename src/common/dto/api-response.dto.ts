// Response shapes used only to document the API in Swagger.
import { User } from '../../user/entities';

export class MessageResponseDto {
  /**
   * HTTP status code
   * @example 200
   */
  code!: number;

  /**
   * Result message
   * @example "OK"
   */
  message!: string;
}

export class JwtTokensDto {
  /**
   * Access token, send as `Authorization: Bearer <accessToken>`
   */
  accessToken!: string;

  /**
   * Refresh token, used for POST /api/auth/token/refresh
   */
  refreshToken!: string;
}

export class TokenResponseDto extends MessageResponseDto {
  data!: JwtTokensDto;
}

export class UserResponseDto extends MessageResponseDto {
  data!: User;
}

export class UserListResponseDto extends MessageResponseDto {
  data!: User[];
}
