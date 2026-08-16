import { z } from "zod";

// ─────────────────────────────────────────────────────────────────────────────
// SCHEMA · auth
// ─────────────────────────────────────────────────────────────────────────────

// Mensajes en clave i18n; resolvemos con `t()` en el resolver del page.
// Mantenerlos como literales acá facilita los unit tests de los schemas.
export const loginSchema = z.object({
  email: z.string().min(1, "auth.errors.emailRequired").email("auth.errors.emailInvalid"),
  password: z.string().min(8, "auth.errors.passwordTooShort"),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const registerSchema = z
  .object({
    // Trim + transform empty → undefined: la responsabilidad de normalizar
    // queda en el schema, no en el call site.
    displayName: z
      .string()
      .trim()
      .transform((v) => (v.length > 0 ? v : undefined))
      .optional(),
    email: z.string().min(1, "auth.errors.emailRequired").email("auth.errors.emailInvalid"),
    password: z.string().min(8, "auth.errors.passwordTooShort"),
    passwordConfirm: z.string().min(8, "auth.errors.passwordTooShort"),
  })
  .refine((data) => data.password === data.passwordConfirm, {
    message: "auth.passwordMismatch",
    path: ["passwordConfirm"],
  });

export type RegisterInput = z.infer<typeof registerSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "auth.errors.currentPasswordRequired"),
    newPassword: z.string().min(8, "auth.errors.passwordTooShort"),
    newPasswordConfirm: z.string().min(8, "auth.errors.passwordTooShort"),
  })
  .refine((data) => data.newPassword === data.newPasswordConfirm, {
    message: "auth.passwordMismatch",
    path: ["newPasswordConfirm"],
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: "auth.errors.newPasswordSameAsCurrent",
    path: ["newPassword"],
  });

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
