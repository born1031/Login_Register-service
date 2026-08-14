import {
  Controller,
  Get,
  Body,
  Patch,
  Delete,
  Param,
  NotFoundException,
} from '@nestjs/common';
import { UserService } from './user.service';
import { UpdateUserDto } from './dto';
import { User } from './entities';

@Controller('user')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get('all')
  async findAll(): Promise<{ code: number; message: string; data?: User[] }> {
    const users = await this.userService.findAllActive();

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
    const user = await this.userService.findOneActiveByUserId(id);

    if (!user) {
      throw new NotFoundException(`User with userId ${id} not found`);
    }

    return {
      code: 200,
      message: 'User retrieved successfully',
      data: user,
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
