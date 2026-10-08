import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { AppService } from './app.service';

describe('AppController', () => {
  let controller: AppController;
  let appService: { getHello: jest.Mock; createHelloMessage: jest.Mock };

  beforeEach(async () => {
    appService = {
      getHello: jest.fn().mockReturnValue('Hello World!'),
      createHelloMessage: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [{ provide: AppService, useValue: appService }],
    }).compile();

    controller = module.get(AppController);
  });

  describe('getHello', () => {
    it('returns the greeting from AppService', () => {
      expect(controller.getHello()).toBe('Hello World!');
      expect(appService.getHello).toHaveBeenCalledTimes(1);
    });
  });

  describe('createMessage', () => {
    it('trims the message and delegates to AppService', async () => {
      appService.createHelloMessage.mockResolvedValue({
        id: '1',
        message: 'hi',
      });

      await expect(controller.createMessage('  hi  ')).resolves.toEqual({
        id: '1',
        message: 'hi',
      });
      expect(appService.createHelloMessage).toHaveBeenCalledWith('hi');
    });

    it.each([undefined, null, 123, '', '   '])(
      'throws BadRequestException for invalid message %p',
      async (value) => {
        await expect(
          controller.createMessage(value as unknown as string),
        ).rejects.toBeInstanceOf(BadRequestException);
        expect(appService.createHelloMessage).not.toHaveBeenCalled();
      },
    );
  });
});
