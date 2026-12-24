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
import { FindUserDto, FindUserQueryDto, UpdateUserDto } from './dto';
import {
  ApiBearerAuth,
  ApiBody,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { BEARER_AUTH } from '../common/swagger';
import { User } from './entities';
import {
  MessageResponseDto,
  PaginationDto,
  UserListResponseDto,
  UserResponseDto,
} from '../common/dto';

@ApiTags('user')
@ApiBearerAuth(BEARER_AUTH)
@ApiUnauthorizedResponse()
@Controller('user')
@UseGuards(JwtGuard)
export class UserController {
  constructor(private readonly userService: UserService) {}

  @ApiOperation({ summary: 'List users' })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 50 })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiOkResponse({ type: UserListResponseDto })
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

  @ApiOperation({ summary: 'Get a user by userId' })
  @ApiOkResponse({ type: UserResponseDto })
  @ApiNotFoundResponse()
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

  @ApiOperation({ summary: 'Search users' })
  @ApiBody({ type: FindUserQueryDto })
  @ApiOkResponse({ type: UserListResponseDto })
  @ApiNotFoundResponse()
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

  @ApiOperation({ summary: 'Update the current user' })
  @ApiOkResponse({ type: UserResponseDto })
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

  @ApiOperation({ summary: 'Delete the current user' })
  @ApiOkResponse({ type: MessageResponseDto })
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
