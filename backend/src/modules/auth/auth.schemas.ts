import { z } from 'zod';
import { email, password } from '../../common/schemas';

export const LoginDto = z.object({ email, password: z.string().min(1).max(128) });
export const TokenPasswordDto = z.object({ token: z.string().min(20).max(100), password });
export const ForgotDto = z.object({ email });
export const ChangePasswordDto = z.object({ currentPassword: z.string().min(1).max(128), newPassword: password });
export type LoginDto = z.infer<typeof LoginDto>;
export type TokenPasswordDto = z.infer<typeof TokenPasswordDto>;
