import {
  Controller,
  Get,
  Body,
  Patch,
  Delete,
  Post,
  Param,
} from '@nestjs/common';
import { UserService } from './user.service';
import { UpdateUserDto } from './dto/update-user.dto';
import { User } from './entities/user.entity';
import { CreateUserDto } from './dto/create-user.dto';

@Controller('user')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Post()
  async create(
    @Body() createUserDto: CreateUserDto,
  ): Promise<{ code: number; message: string; data?: User }> {
    const user = await this.userService.create(createUserDto);

    return {
      code: 201,
      message: 'User created successfully',
      data: user,
    };
  }

  @Get('all')
  async findAll(): Promise<{ code: number; message: string; data?: User[] }> {
    const users = await this.userService.findAll();

    return {
      code: 200,
      message: 'Users retrieved successfully',
      data: users,
    };
  }

  @Get(':id')
  async findOne(
    @Param('id') id: string,
  ): Promise<{ code: number; message: string; data?: User }> {
    const user = await this.userService.findOne(id);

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
