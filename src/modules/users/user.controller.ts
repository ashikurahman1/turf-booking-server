// HTTP layer for admin user management, plus role-aware dashboard stats.
import { asyncHandler, ok, requireUser } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { blockSchema, idParams, roleSchema, userQuery } from "../../schemas.js";
import * as service from "./user.service.js";

export const list = asyncHandler(async (req, res) => {
  const result = await service.listUsers(userQuery.parse(req.query));
  ok(res, result, "OK");
});

export const changeRole = asyncHandler(async (req, res) => {
  const { role } = roleSchema.parse(req.body);
  const user = await service.changeRole(requireUser(req), idParams.parse(req.params).id, role);
  ok(res, { user }, "Role updated");
});

export const setBlocked = asyncHandler(async (req, res) => {
  const { isBlocked } = blockSchema.parse(req.body);
  const user = await service.setBlocked(requireUser(req), idParams.parse(req.params).id, isBlocked);
  ok(res, { user }, isBlocked ? "User blocked" : "User unblocked");
});

// Dashboard numbers. Each role sees only what it is allowed to see.
export const stats = asyncHandler(async (req, res) => {
  const { id, role } = requireUser(req);

  if (role === "ADMIN") {
    const [users, turfs, bookings, paid] = await Promise.all([
      prisma.user.count(),
      prisma.turf.count(),
      prisma.booking.count(),
      prisma.payment.aggregate({ where: { status: "PAID" }, _sum: { amount: true } }),
    ]);
    return ok(res, { role, users, turfs, bookings, revenue: paid._sum.amount || 0 }, "OK");
  }

  if (role === "OWNER") {
    const [turfs, bookings, paid] = await Promise.all([
      prisma.turf.count({ where: { ownerId: id } }),
      prisma.booking.count({ where: { turf: { ownerId: id } } }),
      prisma.payment.aggregate({
        where: { status: "PAID", booking: { turf: { ownerId: id } } },
        _sum: { amount: true },
      }),
    ]);
    return ok(res, { role, turfs, bookings, revenue: paid._sum.amount || 0 }, "OK");
  }

  // USER
  const [bookings, spent] = await Promise.all([
    prisma.booking.count({ where: { userId: id } }),
    prisma.payment.aggregate({ where: { status: "PAID", userId: id }, _sum: { amount: true } }),
  ]);
  ok(res, { role, bookings, spent: spent._sum.amount || 0 }, "OK");
});
