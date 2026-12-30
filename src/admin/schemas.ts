import { z } from "zod";

const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Enter a valid email address").max(254, "Email is too long"));

const name = z.string().trim().min(2, "Name must be at least 2 characters").max(80, "Name is too long");

const password = z
  .string()
  .min(10, "Password must be at least 10 characters")
  .max(128, "Password must be at most 128 characters")
  .regex(/[a-z]/, "Password must contain a lowercase letter")
  .regex(/[A-Z]/, "Password must contain an uppercase letter")
  .regex(/[0-9]/, "Password must contain a number");

const phone = z
  .string()
  .max(20)
  .transform((v) => v.replace(/[\s()-]/g, "").replace(/^(\+91|91(?=\d{10}$)|0(?=\d{10}$))/, ""))
  .refine((v) => v === "" || /^[6-9]\d{9}$/.test(v), "Enter a valid 10-digit mobile number")
  .transform((v) => v || null);

export const listUsersQuery = z.object({
  q: z.string().trim().max(120).optional(),
  status: z.enum(["all", "active", "suspended", "inactive"]).default("all"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
});

export const createUserSchema = z.object({
  name,
  email,
  password,
  phone: phone.optional().default(""),
});

export const updateUserSchema = z.object({
  name: name.optional(),
  email: email.optional(),
  phone: phone.optional(),
});

export const setStatusSchema = z.object({
  status: z.enum(["active", "suspended", "inactive"]),
});

export const userIdParam = z.object({ id: z.uuid("Invalid user id") });

export const planIdParam = z.object({ id: z.uuid("Invalid plan id") });

const planFields = {
  title: z.string().trim().min(2, "Title must be at least 2 characters").max(80, "Title is too long"),
  description: z.string().trim().max(500).optional().nullable(),
  price: z.number().int().min(0, "Price cannot be negative").max(10_000_000),
  durationDays: z.number().int().min(1, "Duration must be at least 1 day").max(3650),
  features: z.array(z.string().trim().min(1).max(120)).max(30).default([]),
  sortOrder: z.number().int().min(0).max(9999).optional(),
};

export const createPlanSchema = z.object(planFields);

export const updatePlanSchema = z.object({
  title: planFields.title.optional(),
  description: planFields.description,
  price: planFields.price.optional(),
  durationDays: planFields.durationDays.optional(),
  features: planFields.features.optional(),
  sortOrder: planFields.sortOrder,
});

export const setPlanStatusSchema = z.object({
  status: z.enum(["active", "inactive"]),
});

export type CreatePlanInput = z.infer<typeof createPlanSchema>;
export type UpdatePlanInput = z.infer<typeof updatePlanSchema>;
export type SetPlanStatusInput = z.infer<typeof setPlanStatusSchema>;

export const couponIdParam = z.object({ id: z.uuid("Invalid coupon id") });

const couponFields = {
  code: z
    .string()
    .trim()
    .min(3, "Code must be at least 3 characters")
    .max(30, "Code is too long")
    .regex(/^[A-Za-z0-9_-]+$/, "Code can only contain letters, numbers, - and _"),
  description: z.string().trim().max(300).optional().nullable(),
  discountType: z.enum(["percent", "flat"]),
  discountValue: z.number().int().min(1, "Discount must be at least 1").max(10_000_000),
  maxUses: z.number().int().min(1, "Max uses must be at least 1").max(1_000_000).optional(),
  expiresAt: z.coerce.date(),
  planIds: z.array(z.uuid("Invalid plan id")).max(50).optional(),
};

export const createCouponSchema = z.object(couponFields).refine(
  (v) => v.discountType !== "percent" || v.discountValue <= 100,
  { message: "Percentage discount cannot exceed 100", path: ["discountValue"] },
);

export const updateCouponSchema = z.object({
  code: couponFields.code.optional(),
  description: couponFields.description,
  discountType: couponFields.discountType.optional(),
  discountValue: couponFields.discountValue.optional(),
  maxUses: couponFields.maxUses,
  expiresAt: couponFields.expiresAt.optional(),
  planIds: couponFields.planIds,
});

export const setCouponStatusSchema = z.object({
  status: z.enum(["active", "inactive"]),
});

export type CreateCouponInput = z.infer<typeof createCouponSchema>;
export type UpdateCouponInput = z.infer<typeof updateCouponSchema>;
export type SetCouponStatusInput = z.infer<typeof setCouponStatusSchema>;

export type ListUsersQuery = z.infer<typeof listUsersQuery>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type SetStatusInput = z.infer<typeof setStatusSchema>;
