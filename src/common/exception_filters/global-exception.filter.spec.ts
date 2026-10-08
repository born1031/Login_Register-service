import {
  ArgumentsHost,
  BadRequestException,
  HttpException,
  Logger,
} from '@nestjs/common';
import { AppException } from '../exceptions';
import { GlobalExceptionFilter } from './global-exception.filter';

interface ErrorBody {
  code: number;
  message: string;
  error: {
    errorId: string;
    errorCode: string;
    source: string;
    path: string;
    method: string;
    timestamp: string;
  };
}

describe('GlobalExceptionFilter', () => {
  let filter: GlobalExceptionFilter;
  let json: jest.Mock;
  let status: jest.Mock;
  let host: ArgumentsHost;

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    filter = new GlobalExceptionFilter();
    json = jest.fn();
    status = jest.fn().mockReturnValue({ json });
    host = {
      switchToHttp: () => ({
        getResponse: () => ({ status }),
        getRequest: () => ({ method: 'GET', url: '/foo' }),
      }),
    } as unknown as ArgumentsHost;
  });

  afterEach(() => jest.restoreAllMocks());

  const body = () => (json.mock.calls as [[ErrorBody]])[0][0];

  it('formats AppException using its errorCode and source', () => {
    filter.catch(
      AppException.notFound('nope', 'USER_NOT_FOUND', 'Svc.x'),
      host,
    );

    expect(status).toHaveBeenCalledWith(404);
    expect(body()).toMatchObject({
      code: 404,
      message: 'nope',
      error: {
        errorCode: 'USER_NOT_FOUND',
        source: 'Svc.x',
        path: '/foo',
        method: 'GET',
      },
    });
    expect(body().error.errorId).toEqual(expect.any(String));
    expect(new Date(body().error.timestamp).toString()).not.toBe(
      'Invalid Date',
    );
  });

  it('joins array messages from validation errors', () => {
    filter.catch(new BadRequestException(['a is bad', 'b is bad']), host);

    expect(status).toHaveBeenCalledWith(400);
    expect(body().message).toBe('a is bad, b is bad');
    expect(body().error.errorCode).toBe('HTTP_400');
    expect(body().error.source).toBe('GET /foo');
  });

  it('uses string payloads of HttpException', () => {
    filter.catch(new HttpException('plain', 403), host);

    expect(status).toHaveBeenCalledWith(403);
    expect(body().message).toBe('plain');
  });

  it('maps generic Error to 500 with its message', () => {
    filter.catch(new Error('boom'), host);

    expect(status).toHaveBeenCalledWith(500);
    expect(body().message).toBe('boom');
    expect(body().error.errorCode).toBe('HTTP_500');
  });

  it('maps unknown thrown values to 500 "Internal server error"', () => {
    filter.catch('weird', host);

    expect(status).toHaveBeenCalledWith(500);
    expect(body().message).toBe('Internal server error');
  });
});
