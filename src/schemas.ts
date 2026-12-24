// Every value a client can send is checked here before any other code sees it.
// The TypeScript types come from the same schemas (z.infer), so a rule and its
// type can never disagree. The client keeps a matching copy in lib/schemas.ts.
import { z } from "zod";

const name = z
  .string({ required_error: "Enter a name" })
  .trim()
  .min(2, "Use at least 2 characters")
  .max(80, "Use at most 80 characters");

// Lower case, so Rahim@mail.com and rahim@mail.com are one account.
const email = z
  .string({ required_error: "Enter your email" })
  .trim()
  .toLowerCase()
  .min(1, "Enter your email")
  .max(254, "This email is too long")
  .email("Enter an email like you@example.com");

const id = z.string().uuid("This link is not valid");

// A real calendar day: 2026-02-31 has the right shape but does not exist.
const date = z.string().refine((d) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const parsed = new Date(`${d}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(d);
}, "Choose a real date");

// In a URL an empty value (?role=) means "not set".
const optional = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess((v) => (v === "" ? undefined : v), schema.optional());

export const idParams = z.object({ id });

// --- Accounts ---
export const registerSchema = z.object({
  name,
  email,
  password: z
    .string({ required_error: "Choose a password" })
    .min(6, "Use at least 6 characters")
    .max(72, "Use at most 72 characters"), // bcrypt ignores anything longer
  role: z.enum(["USER", "OWNER"]).default("USER"), // nobody can sign up as ADMIN
});
export const loginSchema = z.object({
  email,
  password: z.string({ required_error: "Enter your password" }).min(1, "Enter your password").max(200),
});
export const googleSchema = z.object({ credential: z.string().min(1).max(5000) });

// The form that Google posts back to us after a sign-in.
export const googleReturnSchema = googleSchema.extend({
  g_csrf_token: z.string().min(1),
  // The page to open next. Only a path on our own site is accepted.
  state: z.string().max(500).regex(/^\/(?![/\\])/).catch("/dashboard"),
});

// --- Turfs ---
export const turfSchema = z.object({
  name,
  location: z.string().trim().min(2, "Enter the area and city").max(120, "Use at most 120 characters"),
  description: z.string().trim().min(5, "Write at least 5 characters").max(2000, "Use at most 2000 characters"),
  pricePerHour: z
    .number()
    .int("Use a whole number of taka")
    .min(50, "The lowest price is ৳50")
    .max(100000, "The highest price is ৳1,00,000"),
  categoryId: z.string().uuid("Choose a sport"),
  // An empty photo link removes the photo.
  image: z
    .string()
    .trim()
    .max(2000, "This link is too long")
    .refine(
      (link) => link === "" || (link.startsWith("https://") && URL.canParse(link)),
      "Enter a full link that starts with https://",
    )
    .transform((link) => link || null)
    .optional(),
});
export const turfUpdateSchema = turfSchema.partial().extend({ isActive: z.boolean().optional() });

const paging = { page: z.coerce.number().int().min(1).max(10000).default(1) };
export const turfQuery = z.object({
  ...paging,
  limit: z.coerce.number().int().min(1).max(50).default(9),
  search: z.string().trim().max(100).default(""),
  category: optional(id),
  minPrice: optional(z.coerce.number().int().min(0)),
  maxPrice: optional(z.coerce.number().int().min(0)),
  sort: z.enum(["newest", "price"]).default("newest"),
  order: z.enum(["asc", "desc"]).default("desc"),
  date: optional(date),
});

// --- Bookings and payments ---
// The current date and hour in Bangladesh, e.g. "2026-12-25 18". The server may
// run in another time zone, so its own clock would give the wrong day.
function dhakaNow() {
  return new Date(Date.now() + 6 * 3600 * 1000).toISOString().slice(0, 13).replace("T", " ");
}
export const bookingSchema = z
  .object({
    turfId: id,
    date,
    slotHour: z.number().int().min(6, "Turfs open at 6 AM").max(22, "The last hour starts at 10 PM"),
  })
  .refine((b) => `${b.date} ${String(b.slotHour).padStart(2, "0")}` > dhakaNow(), {
    message: "This hour has already started",
    path: ["slotHour"],
  });
export const availabilityQuery = z.object({ turfId: id, date });
export const paymentSchema = z.object({ bookingId: id });

// --- Reviews ---
export const reviewSchema = z.object({
  turfId: id,
  rating: z.number().int().min(1, "Choose 1 to 5 stars").max(5, "Choose 1 to 5 stars"),
  comment: z.string().trim().min(2, "Write a few words").max(1000, "Use at most 1000 characters"),
});
export const reviewUpdateSchema = reviewSchema.omit({ turfId: true }).partial();

// --- Admin ---
export const categorySchema = z.object({
  name: z.string().trim().min(2, "Use at least 2 characters").max(40, "Use at most 40 characters"),
});
const role = z.enum(["USER", "OWNER", "ADMIN"]);
export const roleSchema = z.object({ role });
export const blockSchema = z.object({ isBlocked: z.boolean() });
export const userQuery = z.object({
  ...paging,
  limit: z.coerce.number().int().min(1).max(50).default(10),
  search: z.string().trim().max(100).default(""),
  role: optional(role),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type TurfInput = z.infer<typeof turfSchema>;
export type TurfUpdate = z.infer<typeof turfUpdateSchema>;
export type TurfQuery = z.infer<typeof turfQuery>;
export type BookingInput = z.infer<typeof bookingSchema>;
export type ReviewInput = z.infer<typeof reviewSchema>;
export type ReviewUpdate = z.infer<typeof reviewUpdateSchema>;
export type UserQuery = z.infer<typeof userQuery>;
