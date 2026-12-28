import { truncates } from "bcryptjs";
import { z } from "zod";

const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));
const passwordSchema = z.string()
  .min(12, "Use at least 12 characters.")
  .refine((password) => !truncates(password), "Use a password of at most 72 UTF-8 bytes.");
const tokenSchema = z.string().regex(/^[a-f0-9]{64}$/, "Enter a valid token.");

const nameSchema = z.string().trim().min(1, "Enter your name.").max(100);
export const accountSchema = z.strictObject({ name: nameSchema });

export const signupSchema = z.strictObject({
  name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
});

export const verifyEmailSchema = z.strictObject({
  email: emailSchema,
  code: z.string().regex(/^\d{6}$/, "Enter the six-digit code."),
  password: passwordSchema,
});
export const forgotPasswordSchema = z.strictObject({ email: emailSchema });
export const resetPasswordSchema = z.strictObject({ token: tokenSchema, password: passwordSchema });

export const loginSchema = z.strictObject({ email: emailSchema, password: passwordSchema });
