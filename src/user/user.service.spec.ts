import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { getModelToken } from '@nestjs/mongoose';
import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { UserService } from './user.service';
import { User } from './entities/user.entity';

describe('UserService', () => {
  let service: UserService;
  let userModel: jest.Mock;

  beforeEach(async () => {
    userModel = jest.fn();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserService,
        {
          provide: getModelToken(User.name),
          useValue: userModel,
        },
      ],
    }).compile();

    service = module.get<UserService>(UserService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('throws BadRequestException for mongoose validation errors', async () => {
    const save = jest.fn().mockRejectedValue({
      errors: {
        name: { message: 'name is required' },
        email: { message: 'email is invalid' },
      },
    } as never);

    userModel.mockImplementation(() => ({ save }));

    const promise = service.create({} as never);

    await expect(promise).rejects.toBeInstanceOf(BadRequestException);
    await expect(promise).rejects.toThrow('name is required, email is invalid');
  });

  it('throws BadRequestException for duplicate key errors', async () => {
    const save = jest.fn().mockRejectedValue({
      code: 11000,
      keyPattern: { userId: 1 },
    } as never);

    userModel.mockImplementation(() => ({ save }));

    const promise = service.create({} as never);

    await expect(promise).rejects.toBeInstanceOf(BadRequestException);
    await expect(promise).rejects.toThrow('userId already exists');
  });

  it('rethrows non-mongoose errors', async () => {
    const error = new Error('boom');
    const save = jest.fn().mockRejectedValue(error as never);

    userModel.mockImplementation(() => ({ save }));

    await expect(service.create({} as never)).rejects.toThrow(error);
  });
});
