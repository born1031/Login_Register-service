import mongoose from 'mongoose';
import { UserSchema } from './user.schema';

describe('UserSchema toJSON', () => {
  const UserModel = mongoose.model('UserSchemaSpec', UserSchema);
  const user = new UserModel({
    email: 'a@b.co',
    password: 'argon2-hash',
    name: 'N',
  });

  it('strips the password hash and internal fields', () => {
    const json = user.toJSON() as Record<string, unknown>;

    expect(json).not.toHaveProperty('password');
    expect(json).not.toHaveProperty('_id');
    expect(json).toMatchObject({ email: 'a@b.co', name: 'N' });
  });

  it('strips the password when the document is sent with JSON.stringify', () => {
    expect(JSON.stringify(user)).not.toContain('argon2-hash');
  });

  it('keeps the password in toObject for credential checks', () => {
    expect(user.toObject().password).toBe('argon2-hash');
  });
});
