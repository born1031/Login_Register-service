import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { FindUserQueryDto } from './find-user-query.dto';

// Same options as the global pipe in main.ts
const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});

const validate = (body: unknown) =>
  pipe.transform(body, { type: 'body', metatype: FindUserQueryDto });

describe('FindUserQueryDto (POST /user body)', () => {
  it('accepts filters with pagination', async () => {
    const dto = (await validate({
      email: 'a@b.co',
      name: 'N',
      thirdPartyRawData: { name: 'google', providerUserId: '1' },
      limit: 5,
      page: 2,
    })) as FindUserQueryDto;

    expect(dto).toBeInstanceOf(FindUserQueryDto);
    expect(dto).toMatchObject({ email: 'a@b.co', limit: 5, page: 2 });
  });

  it('accepts an empty body', async () => {
    await expect(validate({})).resolves.toBeInstanceOf(FindUserQueryDto);
  });

  it.each([
    ['unknown field', { foo: 'bar' }],
    ['invalid email', { email: 'nope' }],
    ['query operator instead of a value', { email: { $ne: null } }],
    ['non-integer limit', { limit: 1.5 }],
    ['zero page', { page: 0 }],
    ['unknown nested field', { thirdPartyRawData: { profile: {} } }],
  ])('rejects %s', async (_label, body) => {
    await expect(validate(body)).rejects.toBeInstanceOf(BadRequestException);
  });
});
