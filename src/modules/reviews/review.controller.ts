// HTTP layer for reviews.
import { asyncHandler, ok, requireUser } from "../../lib/http.js";
import { idParams, reviewSchema, reviewUpdateSchema } from "../../schemas.js";
import * as service from "./review.service.js";

export const create = asyncHandler(async (req, res) => {
  const input = reviewSchema.parse(req.body);
  const review = await service.createReview(requireUser(req), input);
  ok(res, { review }, "Review added", 201);
});

export const update = asyncHandler(async (req, res) => {
  const input = reviewUpdateSchema.parse(req.body);
  const review = await service.updateReview(idParams.parse(req.params).id, requireUser(req), input);
  ok(res, { review }, "Review updated");
});

export const remove = asyncHandler(async (req, res) => {
  await service.deleteReview(idParams.parse(req.params).id, requireUser(req));
  ok(res, null, "Review deleted");
});

export const mine = asyncHandler(async (req, res) => {
  const reviews = await service.myReviews(requireUser(req).id);
  ok(res, { reviews }, "OK");
});
