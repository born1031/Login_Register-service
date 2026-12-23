import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PaginationDto } from '../dto';
import { IsOptionalPassword, IsRequiredPassword } from './password.decorator';

class Required {
  @IsRequiredPassword()
  password!: string;
}

class Optional {
  @IsOptionalPassword()
  password?: string;
}

const errorsFor = async <T extends object>(cls: new () => T, v: object) =>
  validate(plainToInstance(cls, v));

describe('password decorators', () => {
  it('accepts a strong password', async () => {
    expect(
      await errorsFor(Required, { password: 'S3cur3!Passw0rd' }),
    ).toHaveLength(0);
  });

  it.each([
    ['too short', 'S3c!a'],
    ['no uppercase', 's3cur3!passw0rd'],
    ['no lowercase', 'S3CUR3!PASSW0RD'],
    ['no number', 'Secure!Password'],
    ['no symbol', 'S3cur3Passw0rd'],
    ['over 128 chars', `S3cur3!${'a'.repeat(130)}`],
  ])('rejects password that is %s', async (_, password) => {
    expect(await errorsFor(Required, { password })).not.toHaveLength(0);
  });

  it('required: rejects missing/empty/non-string', async () => {
    expect(await errorsFor(Required, {})).not.toHaveLength(0);
    expect(await errorsFor(Required, { password: '' })).not.toHaveLength(0);
    expect(
      await errorsFor(Required, { password: 12345678901234 }),
    ).not.toHaveLength(0);
  });

  it('optional: allows missing but validates when provided', async () => {
    expect(await errorsFor(Optional, {})).toHaveLength(0);
    expect(await errorsFor(Optional, { password: 'weak' })).not.toHaveLength(0);
    expect(
      await errorsFor(Optional, { password: 'S3cur3!Passw0rd' }),
    ).toHaveLength(0);
  });
});

describe('PaginationDto', () => {
  it('accepts empty and positive integers', async () => {
    expect(await errorsFor(PaginationDto, {})).toHaveLength(0);
    expect(await errorsFor(PaginationDto, { limit: 10, page: 2 })).toHaveLength(
      0,
    );
  });

  it.each([0, -1, 1.5, '3'])('rejects limit/page = %p', async (v) => {
    expect(await errorsFor(PaginationDto, { limit: v })).not.toHaveLength(0);
    expect(await errorsFor(PaginationDto, { page: v })).not.toHaveLength(0);
  });
});
