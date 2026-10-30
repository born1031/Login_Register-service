import crypto from 'crypto';
import { MailerService } from '@nestjs-modules/mailer';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RedisService } from '../../infra/redis/redis.service';

@Injectable()
export class MailService {
  constructor(
    private readonly configService: ConfigService,
    private readonly mailerService: MailerService,
    private readonly redisService: RedisService,
  ) {}

  async sendMail(to: string, subject: string, content: string): Promise<void> {
    await this.mailerService.sendMail({
      to,
      subject,
      html: content,
    });
  }

  async sendVerificationEmail(email: string, userId: string): Promise<void> {
    const token = Buffer.from(
      `${userId}:${crypto.randomBytes(32).toString('hex')}`,
      'utf8',
    ).toString('base64url');
    const verificationLink = `${this.configService.get('app.domain')}/api/auth/verify-email/${token}`;
    const subject = 'Email Verification';
    const content = `
      <p>Please verify your email by clicking the link below:</p>
      <a href="${verificationLink}">Verify Email</a>
    `;

    await this.redisService.set(`email-verify:${userId}`, token, 300);
    await this.sendMail(email, subject, content);
  }
}
