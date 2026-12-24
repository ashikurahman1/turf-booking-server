// Admin-only user management: list, change role, block/unblock.
import type { Prisma, Role } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { ApiError } from "../../lib/http.js";
import type { AuthUser } from "../../types.js";
import type { UserQuery } from "../../schemas.js";

const publicFields = {
  id: true,
  name: true,
  email: true,
  image: true,
  role: true,
  isBlocked: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

export async function listUsers(query: UserQuery) {
  const { page, limit, search, role } = query;
  const skip = (page - 1) * limit;

  const where: Prisma.UserWhereInput = {
    ...(role ? { role } : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { email: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [total, items] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({ where, select: publicFields, orderBy: { createdAt: "desc" }, skip, take: limit }),
  ]);
  return { items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}

export async function changeRole(admin: AuthUser, id: string, role: Role) {
  if (id === admin.id) throw new ApiError(400, "You cannot change your own role");
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw new ApiError(404, "User not found");
  return prisma.user.update({ where: { id }, data: { role }, select: publicFields });
}

export async function setBlocked(admin: AuthUser, id: string, isBlocked: boolean) {
  if (id === admin.id) throw new ApiError(400, "You cannot block yourself");
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw new ApiError(404, "User not found");
  return prisma.user.update({ where: { id }, data: { isBlocked }, select: publicFields });
}
