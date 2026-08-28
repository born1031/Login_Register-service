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
} from '@nestjs/common';
import { UserService } from './user.service';
import { FindUserDto, UpdateUserDto } from './dto';
import { User } from './entities';
import { PaginationDto } from '../common/dto';

@Controller('user')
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

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() updateUserDto: UpdateUserDto,
  ): Promise<{ code: number; message: string; data?: User }> {
    const updatedUser = await this.userService.update(id, updateUserDto);

    return {
      code: 200,
      message: 'User updated successfully',
      data: updatedUser,
    };
  }

  @Delete(':id')
  async delete(
    @Param('id') id: string,
  ): Promise<{ code: number; message: string }> {
    await this.userService.delete(id);

    return {
      code: 200,
      message: `User with userId ${id} has been deleted`,
    };
  }
}
