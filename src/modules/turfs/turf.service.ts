// Turf business logic: CRUD plus server-side search, filter, sort and pagination.
import type { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { ApiError } from "../../lib/http.js";
import type { AuthUser } from "../../types.js";
import type { TurfInput, TurfQuery, TurfUpdate } from "../../schemas.js";
import { releaseExpiredHolds } from "../bookings/hold.js";

// Build a paginated, filtered, sorted list of turfs. All of this runs on the
// SERVER so the client only receives one page.
export async function listTurfs(query: TurfQuery) {
  const { page, limit, search, minPrice, maxPrice, order } = query;
  const skip = (page - 1) * limit;

  const where: Prisma.TurfWhereInput = {
    isActive: true, // the public list shows only active turfs
    ...(query.category ? { categoryId: query.category } : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { location: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
    ...(minPrice || maxPrice
      ? {
          pricePerHour: {
            ...(minPrice ? { gte: minPrice } : {}),
            ...(maxPrice ? { lte: maxPrice } : {}),
          },
        }
      : {}),
  };

  const orderBy: Prisma.TurfOrderByWithRelationInput =
    query.sort === "price" ? { pricePerHour: order } : { createdAt: order };

  const [total, items] = await Promise.all([
    prisma.turf.count({ where }),
    prisma.turf.findMany({
      where,
      orderBy,
      skip,
      take: limit,
      include: { owner: { select: { name: true } }, category: { select: { name: true } } },
    }),
  ]);

  // Neither of these needs the other, so they run at the same time.
  const [rated, booked] = await Promise.all([
    withRatings(items),
    query.date ? takenHours(items.map((t) => t.id), query.date) : null,
  ]);

  return {
    items: rated.map((t) => ({
      ...t,
      ...(booked && { taken: booked.filter((b) => b.turfId === t.id).map((b) => b.slotHour) }),
    })),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

// The hours already booked on a date, per turf. This lets the list show free
// hours without one extra request per turf.
async function takenHours(turfIds: string[], date: string) {
  await releaseExpiredHolds();
  return prisma.booking.findMany({
    where: { turfId: { in: turfIds }, date, status: { not: "CANCELLED" } },
    select: { turfId: true, slotHour: true },
  });
}

// Attach avgRating and reviewCount to a list of turfs in ONE grouped query,
// instead of one query per turf (which would be slow).
async function withRatings<T extends { id: string }>(turfs: T[]) {
  if (turfs.length === 0) return turfs.map((t) => ({ ...t, avgRating: 0, reviewCount: 0 }));
  const grouped = await prisma.review.groupBy({
    by: ["turfId"],
    where: { turfId: { in: turfs.map((t) => t.id) } },
    _avg: { rating: true },
    _count: { rating: true },
  });
  const byId = new Map(grouped.map((g) => [g.turfId, g]));
  return turfs.map((t) => {
    const r = byId.get(t.id);
    return {
      ...t,
      avgRating: r && r._avg.rating ? Number(r._avg.rating.toFixed(1)) : 0,
      reviewCount: r ? r._count.rating : 0,
    };
  });
}

export async function getTurf(id: string) {
  const turf = await prisma.turf.findUnique({
    where: { id },
    include: {
      owner: { select: { name: true, email: true } },
      category: { select: { id: true, name: true } },
      reviews: {
        orderBy: { createdAt: "desc" },
        include: { user: { select: { name: true, image: true } } },
      },
    },
  });
  if (!turf) throw new ApiError(404, "Turf not found");
  const count = turf.reviews.length;
  const avgRating = count
    ? Number((turf.reviews.reduce((s, r) => s + r.rating, 0) / count).toFixed(1))
    : 0;
  return { ...turf, avgRating, reviewCount: count };
}

export async function createTurf(ownerId: string, data: TurfInput) {
  return prisma.turf.create({ data: { ...data, ownerId } });
}

// Load a turf and make sure this user may change it.
// The owner may change only their own turf; the admin may change any.
async function loadOwned(id: string, user: AuthUser) {
  const turf = await prisma.turf.findUnique({ where: { id } });
  if (!turf) throw new ApiError(404, "Turf not found");
  if (user.role !== "ADMIN" && turf.ownerId !== user.id)
    throw new ApiError(403, "This is not your turf");
  return turf;
}

export async function updateTurf(
  id: string,
  user: AuthUser,
  data: TurfUpdate,
) {
  await loadOwned(id, user);
  return prisma.turf.update({ where: { id }, data });
}

export async function deleteTurf(id: string, user: AuthUser) {
  await loadOwned(id, user);
  // Do not delete a turf that already has bookings; deactivate it instead,
  // so booking history stays intact.
  const bookings = await prisma.booking.count({ where: { turfId: id } });
  if (bookings > 0)
    throw new ApiError(409, "This turf has bookings. Deactivate it instead of deleting.");
  await prisma.turf.delete({ where: { id } });
}

// An owner's own turfs, including inactive ones (for their dashboard).
export async function myTurfs(ownerId: string) {
  return prisma.turf.findMany({ where: { ownerId }, orderBy: { createdAt: "desc" } });
}
