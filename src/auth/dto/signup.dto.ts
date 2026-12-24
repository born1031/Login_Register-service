import { OmitType } from '@nestjs/swagger';
import { CreateUserDto } from '../../user/dto';
import { IsRequiredPassword } from '../../common/validators/password.decorator';

export class SignUpDto extends OmitType(CreateUserDto, ['password'] as const) {
  @IsRequiredPassword()
  password!: string;
}
