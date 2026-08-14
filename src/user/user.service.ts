import {
  Injectable,
  HttpException,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User } from './entities';
import { CreateUserDto, FindUserDto, UpdateUserDto } from './dto';
import { AppException } from '../common/exceptions/app.exception';

@Injectable()
export class UserService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<User>,
  ) {}

  /**
   * Create a new user
   */
  async create(createUserDto: CreateUserDto): Promise<User> {
    try {
      const createdUser = new this.userModel(createUserDto);

      return await createdUser.save().then((user) => user.toJSON());
    } catch (error) {
      this.handleWriteError(
        error,
        'Create user failed:',
        `${this.constructor.name}.create`,
      );
    }
  }

  /**
   * Find all users who are active (email or phone verified)
   */
  async findAllActive(): Promise<User[]> {
    return await this.userModel
      .find({
        $or: [
          { email: { $ne: null }, isEmailVerified: true },
          { phone: { $ne: null }, isPhoneVerified: true },
        ],
      })
      .exec();
  }

  /**
   * Find one user by user info by optional conditions.
   */
  async find(userInfo: FindUserDto): Promise<User | null> {
    const { thirdPartyRawData, ...otherInfo } = userInfo;
    const query: Record<string, unknown> = { ...otherInfo };

    if (thirdPartyRawData) {
      query.thirdPartyRawData = { $elemMatch: thirdPartyRawData };
    }

    const user = await this.userModel
      .findOne(query)
      .exec()
      .then((user) => user?.toJSON());

    return user || null;
  }

  /**
   * Find one user by userId who is active (email or phone verified)
   */
  async findOneActiveByUserId(userId: string): Promise<User | null> {
    const user = await this.userModel
      .findOne({
        userId,
        $or: [
          { email: { $ne: null }, isEmailVerified: true },
          { phone: { $ne: null }, isPhoneVerified: true },
        ],
      })
      .exec()
      .then((user) => user?.toJSON());

    return user || null;
  }

  /**
   * Update a user by userId
   */
  async update(userId: string, updateUserDto: UpdateUserDto): Promise<User> {
    try {
      const updatedUser = await this.userModel
        .findOneAndUpdate({ userId }, updateUserDto, { new: true })
        .exec()
        .then((user) => user?.toJSON());

      if (!updatedUser) {
        throw AppException.notFound(
          `User with userId ${userId} not found`,
          'USER_NOT_FOUND',
          'UserService.update',
        );
      }

      return updatedUser;
    } catch (error) {
      this.handleWriteError(
        error,
        'Update user failed:',
        `${this.constructor.name}.update`,
      );
    }
  }

  /**
   * Delete a user by userId
   */
  async delete(userId: string): Promise<User> {
    const deletedUser = await this.userModel
      .findOneAndDelete({ userId })
      .exec()
      .then((user) => user?.toJSON());

    if (!deletedUser) {
      throw AppException.notFound(
        `User with userId ${userId} not found`,
        'USER_NOT_FOUND',
        'UserService.delete',
      );
    }

    return deletedUser;
  }

  private isMongooseValidationError(
    error: unknown,
  ): error is { errors: Record<string, { message: string }> } {
    return (
      typeof error === 'object' &&
      error !== null &&
      'errors' in error &&
      typeof (error as { errors?: unknown }).errors === 'object'
    );
  }

  private isDuplicateKeyError(
    error: unknown,
  ): error is { code: number; keyPattern: Record<string, unknown> } {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code?: unknown }).code === 11000 &&
      'keyPattern' in error &&
      typeof (error as { keyPattern?: unknown }).keyPattern === 'object'
    );
  }

  private handleWriteError(error: unknown, msg: string, source: string): never {
    if (error instanceof HttpException) {
      throw error;
    }

    if (this.isMongooseValidationError(error)) {
      const messages = Object.values(error.errors).map((err) => err.message);
      throw AppException.badRequest(
        `${msg} ${messages.join(', ')}`,
        'USER_VALIDATION_ERROR',
        source,
      );
    }

    if (this.isDuplicateKeyError(error)) {
      const { keyPattern } = error;
      const field = Object.keys(keyPattern)[0];
      throw AppException.badRequest(
        `${msg} ${field} already exists`,
        'USER_DUPLICATE_KEY',
        source,
      );
    }

    if (error instanceof Error) {
      throw new InternalServerErrorException(error.message);
    }

    throw AppException.internal(msg, 'USER_UNKNOWN_ERROR', source);
  }
}
