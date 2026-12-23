import { HttpException, HttpStatus } from '@nestjs/common';

export class AppException extends HttpException {
  constructor(
    message: string,
    statusCode: number,
    readonly errorCode: string,
    readonly source: string,
  ) {
    super(message, statusCode);
  }

  static badRequest(message: string, errorCode: string, source: string) {
    return new AppException(message, HttpStatus.BAD_REQUEST, errorCode, source);
  }

  static notFound(message: string, errorCode: string, source: string) {
    return new AppException(message, HttpStatus.NOT_FOUND, errorCode, source);
  }

  static internal(message: string, errorCode: string, source: string) {
    return new AppException(
      message,
      HttpStatus.INTERNAL_SERVER_ERROR,
      errorCode,
      source,
    );
  }
}
