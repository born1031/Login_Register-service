import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { AppService } from './app.service';
import { appConfig } from './configs';
import { Message } from './infra/mongoose';

describe('AppService', () => {
  let service: AppService;
  let messageModel: { create: jest.Mock };

  beforeEach(async () => {
    messageModel = { create: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AppService,
        { provide: appConfig.KEY, useValue: { port: 4000 } },
        { provide: getModelToken(Message.name), useValue: messageModel },
      ],
    }).compile();

    service = module.get(AppService);
  });

  it('getHello includes the configured port', () => {
    expect(service.getHello()).toBe(
      'Hello World! this server is running at port 4000',
    );
  });

  describe('createHelloMessage', () => {
    it('persists the message and returns id as string', async () => {
      messageModel.create.mockResolvedValue({
        _id: { toString: () => 'abc123' },
        message: 'hello',
      });

      await expect(service.createHelloMessage('hello')).resolves.toEqual({
        id: 'abc123',
        message: 'hello',
      });
      expect(messageModel.create).toHaveBeenCalledWith({ message: 'hello' });
    });

    it('propagates model errors', async () => {
      messageModel.create.mockRejectedValue(new Error('db down'));

      await expect(service.createHelloMessage('x')).rejects.toThrow('db down');
    });
  });
});
