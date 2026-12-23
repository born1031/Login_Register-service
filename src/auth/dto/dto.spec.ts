import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { SignUpDto } from './signup.dto';
import { ResendVerificationDto } from './resend-verification.dto';
import { CreateUserDto } from '../../user/dto';

const check = (cls: new () => object, v: object) =>
  validate(plainToInstance(cls, v));

describe('SignUpDto', () => {
  const valid = { email: 'a@b.co', password: 'S3cur3!Passw0rd' };

  it('accepts email + strong password', async () => {
    expect(await check(SignUpDto, valid)).toHaveLength(0);
  });

  it('requires a password', async () => {
    const errors = await check(SignUpDto, { email: 'a@b.co' });

    expect(errors.map((e) => e.property)).toContain('password');
  });

  it('rejects weak passwords and invalid emails', async () => {
    expect(
      await check(SignUpDto, { ...valid, password: 'weak' }),
    ).not.toHaveLength(0);
    expect(
      await check(SignUpDto, { ...valid, email: 'nope' }),
    ).not.toHaveLength(0);
  });

  it('validates optional phone (TW) and name', async () => {
    expect(
      await check(SignUpDto, { ...valid, phone: '0912345678' }),
    ).toHaveLength(0);
    expect(await check(SignUpDto, { ...valid, phone: '123' })).not.toHaveLength(
      0,
    );
    expect(await check(SignUpDto, { ...valid, name: 123 })).not.toHaveLength(0);
  });
});

describe('CreateUserDto', () => {
  it('password is optional (third-party signups)', async () => {
    expect(await check(CreateUserDto, { email: 'a@b.co' })).toHaveLength(0);
  });

  it('rejects a weak password when provided', async () => {
    expect(
      await check(CreateUserDto, { email: 'a@b.co', password: 'weak' }),
    ).not.toHaveLength(0);
  });
});

describe('ResendVerificationDto', () => {
  it('accepts a valid email', async () => {
    expect(
      await check(ResendVerificationDto, { email: 'a@b.co' }),
    ).toHaveLength(0);
  });

  it('rejects missing or invalid email', async () => {
    expect(await check(ResendVerificationDto, {})).not.toHaveLength(0);
    expect(
      await check(ResendVerificationDto, { email: 'nope' }),
    ).not.toHaveLength(0);
  });
});
