import { z } from 'zod';
import { email, line, password } from '../../common/schemas';

export const LoginDto = z.object({ email, password: z.string().min(1).max(128) });
export const TokenPasswordDto = z.object({ token: z.string().min(20).max(100), password });
export const ForgotDto = z.object({ email });
export const ChangePasswordDto = z.object({ currentPassword: z.string().min(1).max(128), newPassword: password });
/** Registro de fraterno: sin contraseña (se crea al confirmar el correo, así nadie fija la clave de una cuenta ajena). */
export const RegisterDto = z.object({
  fullName: line(3, 120),
  email,
  phone: line(6, 30).pipe(z.string().regex(/^\+?[0-9 ()-]+$/, 'Teléfono inválido.')).optional(),
  acceptTerms: z.literal(true, 'Debes aceptar los términos y la política de privacidad.'),
  /** Página a la que volver tras confirmar (solo rutas internas del sitio). */
  returnTo: z.string().regex(/^\/[a-z0-9/-]{0,120}$/, 'Ruta inválida.').optional(),
  /** Campo trampa: las personas no lo ven; si viene con texto, es un bot. */
  website: z.string().max(200).optional(),
});
export type RegisterDto = z.infer<typeof RegisterDto>;
/** Datos que la persona puede cambiar ella misma. El correo, la filial, la fila y el rol no: los cambia la administración. */
export const UpdateProfileDto = z
  .strictObject({
    fullName: line(3, 120).optional(),
    phone: line(6, 30).pipe(z.string().regex(/^\+?[0-9 ()-]+$/, 'Teléfono inválido.')).nullable().optional(),
  })
  .refine((d) => d.fullName !== undefined || d.phone !== undefined, 'No hay cambios.');
export type UpdateProfileDto = z.infer<typeof UpdateProfileDto>;
export type LoginDto = z.infer<typeof LoginDto>;
export type TokenPasswordDto = z.infer<typeof TokenPasswordDto>;
