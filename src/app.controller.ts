import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
} from '@nestjs/common';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Post('create-message')
  async createMessage(
    @Body('message') message: string,
  ): Promise<{ id: string; message: string }> {
    if (typeof message !== 'string' || !message.trim()) {
      throw new BadRequestException('message is required');
    }

    return this.appService.createHelloMessage(message.trim());
  }
}
