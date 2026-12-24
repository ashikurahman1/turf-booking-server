import type { Role } from "@prisma/client";

// The shape we attach to req.user after a valid login.
export type AuthUser = { id: string; role: Role; name: string; email: string };
