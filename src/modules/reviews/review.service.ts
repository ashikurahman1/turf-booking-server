// Review logic. A user may review a turf only after a COMPLETED booking there,
// and only once. Users edit or delete their own review; the admin can remove any.
import { prisma } from "../../lib/prisma.js";
import { ApiError } from "../../lib/http.js";
import type { AuthUser } from "../../types.js";
import type { ReviewInput, ReviewUpdate } from "../../schemas.js";

export async function createReview(user: AuthUser, input: ReviewInput) {
  const { turfId } = input;
  // Must have actually played there.
  const played = await prisma.booking.findFirst({
    where: { turfId, userId: user.id, status: "COMPLETED" },
  });
  if (!played)
    throw new ApiError(403, "You can review a turf only after a completed booking");

  const existing = await prisma.review.findUnique({
    where: { turfId_userId: { turfId, userId: user.id } },
  });
  if (existing) throw new ApiError(409, "You already reviewed this turf");

  return prisma.review.create({ data: { ...input, userId: user.id } });
}

// Load a review and check the actor may change it.
async function loadOwned(id: string, user: AuthUser, allowAdmin: boolean) {
  const review = await prisma.review.findUnique({ where: { id } });
  if (!review) throw new ApiError(404, "Review not found");
  const isOwner = review.userId === user.id;
  if (!isOwner && !(allowAdmin && user.role === "ADMIN"))
    throw new ApiError(403, "This is not your review");
  return review;
}

// Only the author edits their own review.
export async function updateReview(
  id: string,
  user: AuthUser,
  data: ReviewUpdate,
) {
  await loadOwned(id, user, false);
  return prisma.review.update({ where: { id }, data });
}

// The author or an admin can delete a review.
export async function deleteReview(id: string, user: AuthUser) {
  await loadOwned(id, user, true);
  await prisma.review.delete({ where: { id } });
}

export async function myReviews(userId: string) {
  return prisma.review.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    include: { turf: { select: { name: true } } },
  });
}
