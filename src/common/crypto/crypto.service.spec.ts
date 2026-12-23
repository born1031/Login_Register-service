import { ConfigService } from '@nestjs/config';
import { CryptoService } from './crypto.service';

describe('CryptoService', () => {
  let service: CryptoService;

  beforeEach(() => {
    const values: Record<string, number> = {
      'argon2.memoryCost': 1024,
      'argon2.timeCost': 2,
      'argon2.parallelism': 1,
    };
    const configService = {
      get: (key: string) => values[key],
    } as unknown as ConfigService;

    service = new CryptoService(configService);
  });

  it('hashes passwords with argon2id', async () => {
    const hash = await service.hashPassword('S3cur3!Passw0rd');

    expect(hash).toMatch(/^\$argon2id\$/);
    expect(hash).not.toContain('S3cur3!Passw0rd');
  });

  it('produces different hashes for the same password (random salt)', async () => {
    const [a, b] = await Promise.all([
      service.hashPassword('S3cur3!Passw0rd'),
      service.hashPassword('S3cur3!Passw0rd'),
    ]);

    expect(a).not.toBe(b);
  });

  it('verifies a correct password', async () => {
    const hash = await service.hashPassword('S3cur3!Passw0rd');

    await expect(service.verifyPassword(hash, 'S3cur3!Passw0rd')).resolves.toBe(
      true,
    );
  });

  it('rejects a wrong password', async () => {
    const hash = await service.hashPassword('S3cur3!Passw0rd');

    await expect(service.verifyPassword(hash, 'wrong')).resolves.toBe(false);
  });
});
