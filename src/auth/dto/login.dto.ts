import { PickType } from '@nestjs/swagger';
import { SignUpDto } from './signup.dto';

// Request body of POST /auth/local/login. Read by the passport-local strategy;
// used here to document the endpoint.
export class LoginDto extends PickType(SignUpDto, [
  'email',
  'password',
] as const) {}
