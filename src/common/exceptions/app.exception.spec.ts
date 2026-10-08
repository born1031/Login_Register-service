import { HttpException, HttpStatus } from '@nestjs/common';
import { AppException } from './app.exception';

describe('AppException', () => {
  it('carries message, status, errorCode and source', () => {
    const ex = new AppException('msg', 418, 'TEAPOT', 'Src.method');

    expect(ex).toBeInstanceOf(HttpException);
    expect(ex.message).toBe('msg');
    expect(ex.getStatus()).toBe(418);
    expect(ex.errorCode).toBe('TEAPOT');
    expect(ex.source).toBe('Src.method');
  });

  it.each([
    ['badRequest', HttpStatus.BAD_REQUEST],
    ['notFound', HttpStatus.NOT_FOUND],
    ['internal', HttpStatus.INTERNAL_SERVER_ERROR],
  ] as const)('%s factory uses the matching status', (factory, status) => {
    const ex = AppException[factory]('m', 'CODE', 'S');

    expect(ex).toBeInstanceOf(AppException);
    expect(ex.getStatus()).toBe(status);
    expect(ex.errorCode).toBe('CODE');
    expect(ex.source).toBe('S');
  });
});
