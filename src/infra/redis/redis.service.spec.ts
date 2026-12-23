import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { RedisService } from './redis.service';

jest.mock('ioredis');

describe('RedisService', () => {
  let service: RedisService;
  let client: Record<
    'on' | 'ping' | 'quit' | 'set' | 'get' | 'del' | 'exists',
    jest.Mock
  >;
  let config: Record<string, unknown>;

  beforeEach(async () => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    config = {};
    client = {
      on: jest.fn(),
      ping: jest.fn().mockResolvedValue('PONG'),
      quit: jest.fn().mockResolvedValue('OK'),
      set: jest.fn(),
      get: jest.fn(),
      del: jest.fn(),
      exists: jest.fn(),
    };
    client.on.mockReturnValue(client);
    (Redis as unknown as jest.Mock).mockImplementation(() => client);

    const configService = {
      get: (key: string, def?: unknown) => config[key] ?? def,
    } as unknown as ConfigService;

    service = new RedisService(configService);
    await service.onModuleInit();
  });

  afterEach(() => jest.restoreAllMocks());

  describe('onModuleInit', () => {
    it('connects with default host/port and no password', () => {
      expect(Redis).toHaveBeenCalledWith({ host: 'localhost', port: 6379 });
      expect(client.ping).toHaveBeenCalled();
      expect(client.on).toHaveBeenCalledWith('error', expect.any(Function));
    });

    it('uses configured host, port and password', async () => {
      config = {
        'redis.host': 'r',
        'redis.port': 1234,
        'redis.password': 'pw',
      };
      await new RedisService({
        get: (k: string, d?: unknown) => config[k] ?? d,
      } as unknown as ConfigService).onModuleInit();

      expect(Redis).toHaveBeenLastCalledWith({
        host: 'r',
        port: 1234,
        password: 'pw',
      });
    });
  });

  it('onModuleDestroy quits the client', async () => {
    await service.onModuleDestroy();

    expect(client.quit).toHaveBeenCalled();
  });

  describe('set', () => {
    it('sets with EX when a ttl is given', async () => {
      client.set.mockResolvedValue('OK');

      await expect(service.set('k', 'v', 60)).resolves.toBe('OK');
      expect(client.set).toHaveBeenCalledWith('k', 'v', 'EX', 60);
    });

    it('sets without expiry when no ttl is given', async () => {
      await service.set('k', 'v');

      expect(client.set).toHaveBeenCalledWith('k', 'v');
    });
  });

  it('get returns the stored value', async () => {
    client.get.mockResolvedValue('v');

    await expect(service.get('k')).resolves.toBe('v');
    expect(client.get).toHaveBeenCalledWith('k');
  });

  it('delete returns the number of removed keys', async () => {
    client.del.mockResolvedValue(1);

    await expect(service.delete('k')).resolves.toBe(1);
    expect(client.del).toHaveBeenCalledWith('k');
  });

  it('exists returns the redis exists count', async () => {
    client.exists.mockResolvedValue(0);

    await expect(service.exists('k')).resolves.toBe(0);
    expect(client.exists).toHaveBeenCalledWith('k');
  });
});
