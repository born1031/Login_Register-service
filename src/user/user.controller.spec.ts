import { NotFoundException, UnauthorizedException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import type { Request } from 'express';
import { UserController } from './user.controller';
import { UserService } from './user.service';
import { JwtGuard } from '../common/guards';

describe('UserController', () => {
  let controller: UserController;
  let userService: Record<'findAll' | 'find' | 'update' | 'delete', jest.Mock>;

  const reqWith = (user: object) => ({ user }) as unknown as Request;

  beforeEach(async () => {
    userService = {
      findAll: jest.fn(),
      find: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [UserController],
      providers: [{ provide: UserService, useValue: userService }],
    })
      .overrideGuard(JwtGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get(UserController);
  });

  describe('findAll (GET /user/all)', () => {
    it('converts page/limit into limit/skip', async () => {
      userService.findAll.mockResolvedValue([{ userId: 'u1' }]);

      const res = await controller.findAll(10, 3);

      expect(userService.findAll).toHaveBeenCalledWith(10, 20);
      expect(res).toEqual({
        code: 200,
        message: 'Users retrieved successfully',
        data: [{ userId: 'u1' }],
      });
    });

    it('defaults to limit 50 / page 1 when values are falsy', async () => {
      userService.findAll.mockResolvedValue([]);

      await controller.findAll(0, 0);

      expect(userService.findAll).toHaveBeenCalledWith(50, 0);
    });
  });

  describe('findOneByUserId (GET /user/:id)', () => {
    it('returns the matching user', async () => {
      userService.find.mockResolvedValue([{ userId: 'u1' }]);

      const res = await controller.findOneByUserId('u1');

      expect(userService.find).toHaveBeenCalledWith({ userId: 'u1' }, 1, 0);
      expect(res.data).toEqual({ userId: 'u1' });
      expect(res.code).toBe(200);
    });

    it('throws NotFoundException when none found', async () => {
      userService.find.mockResolvedValue([]);

      await expect(controller.findOneByUserId('x')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('findUser (POST /user)', () => {
    it('searches with defaults when pagination is omitted', async () => {
      userService.find.mockResolvedValue([{ userId: 'u1' }]);

      const res = await controller.findUser({ email: 'a@b.co' });

      expect(userService.find).toHaveBeenCalledWith({ email: 'a@b.co' }, 50, 0);
      expect(res.data).toEqual([{ userId: 'u1' }]);
    });

    it('strips limit/page from the filter and computes skip', async () => {
      userService.find.mockResolvedValue([{ userId: 'u1' }]);

      await controller.findUser({ name: 'N', limit: 5, page: 3 });

      expect(userService.find).toHaveBeenCalledWith({ name: 'N' }, 5, 10);
    });

    it.each([[[]], [null]])('throws NotFoundException for %p', async (r) => {
      userService.find.mockResolvedValue(r);

      await expect(controller.findUser({})).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('update (PATCH /user)', () => {
    it("updates the authenticated user's record", async () => {
      userService.update.mockResolvedValue({ userId: 'u1', name: 'N' });

      const res = await controller.update(
        { name: 'N' },
        reqWith({ userId: 'u1' }),
      );

      expect(userService.update).toHaveBeenCalledWith('u1', { name: 'N' });
      expect(res).toEqual({
        code: 200,
        message: 'User updated successfully',
        data: { userId: 'u1', name: 'N' },
      });
    });

    it('throws UnauthorizedException without a userId on the token', async () => {
      await expect(controller.update({}, reqWith({}))).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(userService.update).not.toHaveBeenCalled();
    });
  });

  describe('delete (DELETE /user)', () => {
    it('deletes the authenticated user', async () => {
      userService.delete.mockResolvedValue({ userId: 'u1' });

      const res = await controller.delete(reqWith({ userId: 'u1' }));

      expect(userService.delete).toHaveBeenCalledWith('u1');
      expect(res).toEqual({
        code: 200,
        message: 'User with userId u1 has been deleted',
      });
    });

    it('throws UnauthorizedException without a userId on the token', async () => {
      await expect(controller.delete(reqWith({}))).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(userService.delete).not.toHaveBeenCalled();
    });
  });
});
