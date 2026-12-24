import { getModelToken } from '@nestjs/mongoose';
import { InternalServerErrorException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { UserService } from './user.service';
import { User } from './entities';
import { AppException } from '../common/exceptions';

const rejection = async (promise: Promise<unknown>): Promise<AppException> => {
  try {
    await promise;
  } catch (e) {
    return e as AppException;
  }
  throw new Error('Expected promise to reject');
};

const doc = (data: object) => ({ toJSON: () => data });

// Chainable query mock: find().limit().skip().exec()
const query = (result: unknown) => {
  const q: Record<string, jest.Mock> = {};
  q.limit = jest.fn().mockReturnValue(q);
  q.skip = jest.fn().mockReturnValue(q);
  q.exec = jest.fn().mockResolvedValue(result);
  return q;
};

describe('UserService', () => {
  let service: UserService;
  let userModel: jest.Mock & {
    find: jest.Mock;
    findOne: jest.Mock;
    findOneAndUpdate: jest.Mock;
    findOneAndDelete: jest.Mock;
  };

  beforeEach(async () => {
    userModel = Object.assign(jest.fn(), {
      find: jest.fn(),
      findOne: jest.fn(),
      findOneAndUpdate: jest.fn(),
      findOneAndDelete: jest.fn(),
    });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserService,
        { provide: getModelToken(User.name), useValue: userModel },
      ],
    }).compile();

    service = module.get(UserService);
  });

  describe('create', () => {
    it('saves a new user and returns its JSON', async () => {
      const save = jest
        .fn()
        .mockResolvedValue(doc({ userId: 'u1', email: 'a@b.co' }));
      userModel.mockImplementation(() => ({ save }));

      await expect(service.create({ email: 'a@b.co' })).resolves.toEqual({
        userId: 'u1',
        email: 'a@b.co',
      });
      expect(userModel).toHaveBeenCalledWith({ email: 'a@b.co' });
    });

    it('maps mongoose validation errors to USER_VALIDATION_ERROR (400)', async () => {
      const save = jest.fn().mockRejectedValue({
        errors: {
          name: { message: 'name is required' },
          email: { message: 'email is invalid' },
        },
      });
      userModel.mockImplementation(() => ({ save }));

      const err = await rejection(service.create({} as never));

      expect(err).toBeInstanceOf(AppException);
      expect(err.getStatus()).toBe(400);
      expect(err.errorCode).toBe('USER_VALIDATION_ERROR');
      expect(err.message).toContain('name is required, email is invalid');
    });

    it('maps duplicate key errors to USER_DUPLICATE_KEY (400)', async () => {
      const save = jest
        .fn()
        .mockRejectedValue({ code: 11000, keyPattern: { email: 1 } });
      userModel.mockImplementation(() => ({ save }));

      const err = await rejection(service.create({} as never));

      expect(err).toBeInstanceOf(AppException);
      expect(err.getStatus()).toBe(400);
      expect(err.errorCode).toBe('USER_DUPLICATE_KEY');
      expect(err.message).toContain('email already exists');
    });

    it('wraps generic errors in InternalServerErrorException', async () => {
      const save = jest.fn().mockRejectedValue(new Error('boom'));
      userModel.mockImplementation(() => ({ save }));

      const promise = service.create({} as never);

      await expect(promise).rejects.toBeInstanceOf(
        InternalServerErrorException,
      );
      await expect(promise).rejects.toThrow('boom');
    });

    it('throws USER_UNKNOWN_ERROR for non-Error values', async () => {
      const save = jest.fn().mockRejectedValue('weird');
      userModel.mockImplementation(() => ({ save }));

      const err = await rejection(service.create({} as never));

      expect(err).toBeInstanceOf(AppException);
      expect(err.getStatus()).toBe(500);
      expect(err.errorCode).toBe('USER_UNKNOWN_ERROR');
    });
  });

  describe('findAll', () => {
    it('applies limit and skip', async () => {
      const q = query([{ userId: 'u1' }]);
      userModel.find.mockReturnValue(q);

      await expect(service.findAll(10, 20)).resolves.toEqual([
        { userId: 'u1' },
      ]);
      expect(q.limit).toHaveBeenCalledWith(10);
      expect(q.skip).toHaveBeenCalledWith(20);
    });

    it.each([
      [0, 0],
      [-5, 0],
      [10, -1],
    ])(
      'falls back to 50/0 for invalid limit=%i skip=%i',
      async (limit, skip) => {
        const q = query([]);
        userModel.find.mockReturnValue(q);

        await service.findAll(limit, skip);

        expect(q.limit).toHaveBeenCalledWith(50);
        expect(q.skip).toHaveBeenCalledWith(0);
      },
    );

    it('defaults to 50/0', async () => {
      const q = query([]);
      userModel.find.mockReturnValue(q);

      await service.findAll();

      expect(q.limit).toHaveBeenCalledWith(50);
      expect(q.skip).toHaveBeenCalledWith(0);
    });
  });

  describe('find', () => {
    it('drops undefined fields and returns JSON of each user', async () => {
      const q = query([doc({ userId: 'u1' }), doc({ userId: 'u2' })]);
      userModel.find.mockReturnValue(q);

      const users = await service.find(
        { email: 'a@b.co', name: undefined },
        5,
        10,
      );

      expect(userModel.find).toHaveBeenCalledWith({ email: 'a@b.co' });
      expect(q.limit).toHaveBeenCalledWith(5);
      expect(q.skip).toHaveBeenCalledWith(10);
      expect(users).toEqual([{ userId: 'u1' }, { userId: 'u2' }]);
    });

    it('turns thirdPartyRawData into an $elemMatch query', async () => {
      userModel.find.mockReturnValue(query([]));

      await service.find({
        thirdPartyRawData: { name: ' Google ', providerUserId: '1' },
      });

      expect(userModel.find).toHaveBeenCalledWith({
        thirdPartyRawData: {
          $elemMatch: { name: 'google', providerUserId: '1' },
        },
      });
    });

    it('ignores an empty thirdPartyRawData filter', async () => {
      userModel.find.mockReturnValue(query([]));

      await service.find({ email: 'a@b.co', thirdPartyRawData: {} });

      expect(userModel.find).toHaveBeenCalledWith({ email: 'a@b.co' });
    });

    it('returns an empty array when nothing matches', async () => {
      userModel.find.mockReturnValue(query([]));

      await expect(service.find({ email: 'x@y.zz' })).resolves.toEqual([]);
    });

    it('falls back to 50/0 for invalid pagination', async () => {
      const q = query([]);
      userModel.find.mockReturnValue(q);

      await service.find({}, 0, -1);

      expect(q.limit).toHaveBeenCalledWith(50);
      expect(q.skip).toHaveBeenCalledWith(0);
    });
  });

  describe('findOneWithPassword', () => {
    it('returns the plain object, password included, via toObject', async () => {
      const user = { userId: 'u1', email: 'a@b.co', password: 'hash' };
      const toJSON = jest.fn();
      userModel.findOne.mockReturnValue(
        query({ toObject: () => user, toJSON }),
      );

      await expect(
        service.findOneWithPassword({ email: 'a@b.co' }),
      ).resolves.toEqual(user);
      expect(userModel.findOne).toHaveBeenCalledWith({ email: 'a@b.co' });
      expect(toJSON).not.toHaveBeenCalled();
    });

    it('builds the same third-party query as find', async () => {
      userModel.findOne.mockReturnValue(query(null));

      await expect(
        service.findOneWithPassword({
          thirdPartyRawData: { name: ' Google ', providerUserId: ' 1 ' },
        }),
      ).resolves.toBeNull();
      expect(userModel.findOne).toHaveBeenCalledWith({
        thirdPartyRawData: {
          $elemMatch: { name: 'google', providerUserId: '1' },
        },
      });
    });
  });

  describe('update', () => {
    const exec = (value: unknown) => ({
      exec: jest.fn().mockResolvedValue(value),
    });

    it('updates by userId and returns the new JSON', async () => {
      userModel.findOneAndUpdate.mockReturnValue(
        exec(doc({ userId: 'u1', name: 'N' })),
      );

      await expect(service.update('u1', { name: 'N' })).resolves.toEqual({
        userId: 'u1',
        name: 'N',
      });
      expect(userModel.findOneAndUpdate).toHaveBeenCalledWith(
        { userId: 'u1' },
        { name: 'N' },
        { new: true },
      );
    });

    it('throws USER_NOT_FOUND (404) when the user does not exist', async () => {
      userModel.findOneAndUpdate.mockReturnValue(exec(null));

      const err = await rejection(service.update('nope', {}));

      expect(err).toBeInstanceOf(AppException);
      expect(err.getStatus()).toBe(404);
      expect(err.errorCode).toBe('USER_NOT_FOUND');
    });

    it('maps duplicate key errors', async () => {
      userModel.findOneAndUpdate.mockReturnValue({
        exec: jest
          .fn()
          .mockRejectedValue({ code: 11000, keyPattern: { phone: 1 } }),
      });

      const err = await rejection(service.update('u1', {}));

      expect(err.errorCode).toBe('USER_DUPLICATE_KEY');
    });
  });

  describe('delete', () => {
    it('deletes by userId and returns the removed user', async () => {
      userModel.findOneAndDelete.mockReturnValue({
        exec: jest.fn().mockResolvedValue(doc({ userId: 'u1' })),
      });

      await expect(service.delete('u1')).resolves.toEqual({ userId: 'u1' });
      expect(userModel.findOneAndDelete).toHaveBeenCalledWith({ userId: 'u1' });
    });

    it('throws USER_NOT_FOUND (404) when missing', async () => {
      userModel.findOneAndDelete.mockReturnValue({
        exec: jest.fn().mockResolvedValue(null),
      });

      const err = await rejection(service.delete('nope'));

      expect(err).toBeInstanceOf(AppException);
      expect(err.getStatus()).toBe(404);
      expect(err.errorCode).toBe('USER_NOT_FOUND');
    });
  });
});
