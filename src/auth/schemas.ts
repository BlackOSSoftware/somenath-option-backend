import { z } from "zod";

const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Enter a valid email address").max(254, "Email is too long"));

const newPassword = z
  .string()
  .min(10, "Password must be at least 10 characters")
  .max(128, "Password must be at most 128 characters")
  .regex(/[a-z]/, "Password must contain a lowercase letter")
  .regex(/[A-Z]/, "Password must contain an uppercase letter")
  .regex(/[0-9]/, "Password must contain a number");

const name = z.string().trim().min(2, "Name must be at least 2 characters").max(80, "Name is too long");

const PHONE_MESSAGE = "Enter a valid 10-digit mobile number";

/** Accepts an Indian mobile number with optional +91/0 prefix; empty clears it. */
const phone = z
  .string()
  .max(20, PHONE_MESSAGE)
  .transform((v) => v.replace(/[\s()-]/g, "").replace(/^(\+91|91(?=\d{10}$)|0(?=\d{10}$))/, ""))
  .refine((v) => v === "" || /^[6-9]\d{9}$/.test(v), PHONE_MESSAGE)
  .transform((v) => v || null);

export const updateProfileSchema = z.object({ name, phone });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required").max(128, "Password is too long"),
    newPassword,
  })
  .refine((v) => v.currentPassword !== v.newPassword, {
    path: ["newPassword"],
    message: "New password must be different from the current one",
  });

export const registerSchema = z.object({
  name,
  email,
  password: newPassword,
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Password is required").max(128, "Password is too long"),
  rememberMe: z.boolean().default(false),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
