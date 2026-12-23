import { Test, TestingModule } from '@nestjs/testing';
import { MailerService } from '@nestjs-modules/mailer';
import { ConfigService } from '@nestjs/config';
import { MailService } from './mail.service';
import { RedisService } from '../../infra/redis/redis.service';

describe('MailService', () => {
  let service: MailService;
  let mailerService: { sendMail: jest.Mock };
  let redisService: { set: jest.Mock };

  beforeEach(async () => {
    mailerService = { sendMail: jest.fn().mockResolvedValue(undefined) };
    redisService = { set: jest.fn().mockResolvedValue('OK') };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MailService,
        {
          provide: ConfigService,
          useValue: {
            get: (k: string) =>
              k === 'app.domain' ? 'https://x.dev' : undefined,
          },
        },
        { provide: MailerService, useValue: mailerService },
        { provide: RedisService, useValue: redisService },
      ],
    }).compile();

    service = module.get<MailService>(MailService);
  });

  describe('sendMail', () => {
    it('sends the content as html', async () => {
      await service.sendMail('a@b.co', 'Hi', '<p>x</p>');

      expect(mailerService.sendMail).toHaveBeenCalledWith({
        to: 'a@b.co',
        subject: 'Hi',
        html: '<p>x</p>',
      });
    });

    it('propagates mailer errors', async () => {
      mailerService.sendMail.mockRejectedValue(new Error('smtp down'));

      await expect(service.sendMail('a@b.co', 'Hi', 'x')).rejects.toThrow(
        'smtp down',
      );
    });
  });

  describe('sendVerificationEmail', () => {
    const getToken = (): string =>
      (redisService.set.mock.calls[0] as [string, string, number])[1];

    it('stores a base64url token prefixed with the userId for 300s', async () => {
      await service.sendVerificationEmail('a@b.co', 'u1');

      const token = getToken();
      expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
      expect(Buffer.from(token, 'base64url').toString('utf8')).toMatch(
        /^u1:[0-9a-f]{64}$/,
      );
      expect(redisService.set).toHaveBeenCalledWith(
        'email-verify:u1',
        token,
        300,
      );
    });

    it('mails a verification link built from app.domain and the token', async () => {
      await service.sendVerificationEmail('a@b.co', 'u1');

      const { to, subject, html } = (
        mailerService.sendMail.mock.calls[0] as [
          { to: string; subject: string; html: string },
        ]
      )[0];
      expect(to).toBe('a@b.co');
      expect(subject).toBe('Email Verification');
      expect(html).toContain(
        `href="https://x.dev/api/auth/verify-email/${getToken()}"`,
      );
    });

    it('stores the token before sending the mail', async () => {
      const order: string[] = [];
      redisService.set.mockImplementation(() => {
        order.push('set');
        return Promise.resolve('OK');
      });
      mailerService.sendMail.mockImplementation(() => {
        order.push('send');
        return Promise.resolve();
      });

      await service.sendVerificationEmail('a@b.co', 'u1');

      expect(order).toEqual(['set', 'send']);
    });

    it('does not send the mail when storing the token fails', async () => {
      redisService.set.mockRejectedValue(new Error('redis down'));

      await expect(
        service.sendVerificationEmail('a@b.co', 'u1'),
      ).rejects.toThrow('redis down');
      expect(mailerService.sendMail).not.toHaveBeenCalled();
    });

    it('generates a different token on each call', async () => {
      await service.sendVerificationEmail('a@b.co', 'u1');
      await service.sendVerificationEmail('a@b.co', 'u1');

      const [[, t1], [, t2]] = redisService.set.mock.calls as [
        [string, string],
        [string, string],
      ];
      expect(t1).not.toBe(t2);
    });
  });
});
