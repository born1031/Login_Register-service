import {
  Controller,
  Get,
  Body,
  Patch,
  Delete,
  Param,
  NotFoundException,
  Post,
  Query,
  UseGuards,
  Request,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request as ExpressRequest } from 'express';
import { JwtGuard } from '../common/guards';
import { UserService } from './user.service';
import { FindUserDto, UpdateUserDto } from './dto';
import { User } from './entities';
import { PaginationDto } from '../common/dto';

@Controller('user')
@UseGuards(JwtGuard)
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get('all')
  async findAll(
    @Query('limit') limit: number = 50,
    @Query('page') page: number = 1,
  ): Promise<{ code: number; message: string; data?: User[] }> {
    if (!limit || !page) {
      limit = 50;
      page = 1;
    }

    const users = await this.userService.findAll(limit, --page * limit);

    return {
      code: 200,
      message: 'Users retrieved successfully',
      data: users,
    };
  }

  @Get(':id')
  async findOneByUserId(
    @Param('id') id: string,
  ): Promise<{ code: number; message: string; data?: User }> {
    const user = await this.userService
      .find({ userId: id }, 1, 0)
      .then((users) => users[0]);

    if (!user) {
      throw new NotFoundException(`User with userId ${id} not found`);
    }

    return {
      code: 200,
      message: 'User retrieved successfully',
      data: user,
    };
  }

  @Post('')
  async findUser(
    @Body() userInfo: FindUserDto & PaginationDto,
  ): Promise<{ code: number; message: string; data?: User[] }> {
    const { limit, page, ...rest } = userInfo;
    const tempLimit = !limit ? 50 : limit;
    let tempPage = !page ? 1 : page;

    const users = await this.userService.find(
      rest,
      tempLimit,
      --tempPage * tempLimit,
    );

    if (!users || users.length === 0) {
      throw new NotFoundException('User not found');
    }

    return {
      code: 200,
      message: 'User retrieved successfully',
      data: users,
    };
  }

  @Patch()
  async update(
    @Body() updateUserDto: UpdateUserDto,
    @Request() req: ExpressRequest,
  ): Promise<{ code: number; message: string; data?: User }> {
    const { userId } = req.user as User;

    if (!userId) {
      throw new UnauthorizedException('User not authorized');
    }

    const updatedUser = await this.userService.update(userId, updateUserDto);

    return {
      code: 200,
      message: 'User updated successfully',
      data: updatedUser,
    };
  }

  @Delete()
  async delete(
    @Request() req: ExpressRequest,
  ): Promise<{ code: number; message: string }> {
    const { userId } = req.user as User;

    if (!userId) {
      throw new UnauthorizedException('User not authorized');
    }

    // TODO: Change action to update the user's status to inactive instead of deleting permanently.
    await this.userService.delete(userId);

    return {
      code: 200,
      message: `User with userId ${userId} has been deleted`,
    };
  }
}
