// Booking business logic. The key rule: one turf, one date, one hour -> one booking.
import { prisma } from "../../lib/prisma.js";
import { ApiError } from "../../lib/http.js";
import type { AuthUser } from "../../types.js";
import type { BookingInput } from "../../schemas.js";
import { closeCheckout, holdUntil, refundAndCancel, releaseExpiredHolds } from "./hold.js";

// Which hours are already taken for a turf on a given day.
export async function getAvailability(turfId: string, date: string) {
  await releaseExpiredHolds();
  const taken = await prisma.booking.findMany({
    where: { turfId, date, status: { not: "CANCELLED" } },
    select: { slotHour: true },
  });
  return taken.map((b) => b.slotHour);
}

// Create a PENDING booking. Payment happens next, in the payment module.
export async function createBooking(
  user: AuthUser,
  input: BookingInput,
) {
  const { turfId, date, slotHour } = input;
  const turf = await prisma.turf.findUnique({ where: { id: turfId } });
  if (!turf || !turf.isActive) throw new ApiError(404, "Turf not available");
  await releaseExpiredHolds();

  try {
    // One transaction: check the slot is free, then take it. The database
    // partial unique index is the real guard against two requests racing; this
    // check gives a friendly message in the normal case.
    return await prisma.$transaction(async (tx) => {
      const clash = await tx.booking.findFirst({
        where: { turfId, date, slotHour, status: { not: "CANCELLED" } },
      });
      if (clash) throw new ApiError(409, "This slot is already booked");

      return tx.booking.create({
        data: { turfId, userId: user.id, date, slotHour, amount: turf.pricePerHour, status: "PENDING" },
      });
    });
  } catch (err) {
    if ((err as { code?: string }).code === "P2002")
      throw new ApiError(409, "This slot is already booked");
    throw err;
  }
}

export async function myBookings(userId: string) {
  await releaseExpiredHolds();
  const bookings = await prisma.booking.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    include: {
      turf: { select: { name: true, location: true, image: true } },
      payment: { select: { status: true } },
    },
  });
  // Tell the player how long an unpaid hour stays theirs.
  return bookings.map((b) => ({ ...b, holdUntil: b.status === "PENDING" ? holdUntil(b) : null }));
}

export async function ownerBookings(ownerId: string) {
  await releaseExpiredHolds();
  return prisma.booking.findMany({
    where: { turf: { ownerId } },
    orderBy: { createdAt: "desc" },
    include: {
      turf: { select: { name: true } },
      user: { select: { name: true, email: true } },
      payment: { select: { status: true } },
    },
  });
}

// Load a booking and check this user may act on it.
async function loadForActor(id: string, user: AuthUser) {
  const booking = await prisma.booking.findUnique({
    where: { id },
    include: { turf: { select: { ownerId: true } }, payment: true },
  });
  if (!booking) throw new ApiError(404, "Booking not found");

  const isOwnerOfTurf = booking.turf.ownerId === user.id;
  const isBooker = booking.userId === user.id;
  if (user.role !== "ADMIN" && !isOwnerOfTurf && !isBooker)
    throw new ApiError(403, "You cannot change this booking");
  return { booking, isOwnerOfTurf, isBooker };
}

export async function approveBooking(id: string, user: AuthUser) {
  const { booking, isOwnerOfTurf } = await loadForActor(id, user);
  if (user.role !== "ADMIN" && !isOwnerOfTurf)
    throw new ApiError(403, "Only the turf owner can approve");
  if (booking.status !== "PAID") throw new ApiError(409, "Only a paid booking can be approved");
  return prisma.booking.update({ where: { id }, data: { status: "APPROVED" } });
}

export async function completeBooking(id: string, user: AuthUser) {
  const { booking, isOwnerOfTurf } = await loadForActor(id, user);
  if (user.role !== "ADMIN" && !isOwnerOfTurf)
    throw new ApiError(403, "Only the turf owner can complete");
  if (booking.status !== "APPROVED")
    throw new ApiError(409, "Only an approved booking can be completed");
  return prisma.booking.update({ where: { id }, data: { status: "COMPLETED" } });
}

export async function cancelBooking(id: string, user: AuthUser) {
  const { booking, isBooker } = await loadForActor(id, user);
  if (["COMPLETED", "CANCELLED"].includes(booking.status))
    throw new ApiError(409, "This booking cannot be cancelled");
  if (isBooker && user.role === "USER" && !["PENDING", "PAID"].includes(booking.status))
    throw new ApiError(409, "This booking can no longer be cancelled");
  if (booking.status === "PENDING" && (await closeCheckout(booking)))
    throw new ApiError(409, "This booking was just paid. Refresh to see it.");
  if (booking.payment?.status === "PAID") return refundAndCancel(booking);
  return prisma.booking.update({ where: { id }, data: { status: "CANCELLED" } });
}
