// HTTP layer for bookings.
import { asyncHandler, ok, requireUser } from "../../lib/http.js";
import { availabilityQuery, bookingSchema, idParams } from "../../schemas.js";
import * as service from "./booking.service.js";

export const availability = asyncHandler(async (req, res) => {
  const { turfId, date } = availabilityQuery.parse(req.query);
  const taken = await service.getAvailability(turfId, date);
  ok(res, { taken }, "OK");
});

export const create = asyncHandler(async (req, res) => {
  const input = bookingSchema.parse(req.body);
  const booking = await service.createBooking(requireUser(req), input);
  ok(res, { booking }, "Booking created, continue to payment", 201);
});

export const mine = asyncHandler(async (req, res) => {
  const bookings = await service.myBookings(requireUser(req).id);
  ok(res, { bookings }, "OK");
});

export const forOwner = asyncHandler(async (req, res) => {
  const bookings = await service.ownerBookings(requireUser(req).id);
  ok(res, { bookings }, "OK");
});

export const approve = asyncHandler(async (req, res) => {
  const booking = await service.approveBooking(idParams.parse(req.params).id, requireUser(req));
  ok(res, { booking }, "Booking approved");
});

export const complete = asyncHandler(async (req, res) => {
  const booking = await service.completeBooking(idParams.parse(req.params).id, requireUser(req));
  ok(res, { booking }, "Booking completed");
});

export const cancel = asyncHandler(async (req, res) => {
  const booking = await service.cancelBooking(idParams.parse(req.params).id, requireUser(req));
  ok(res, { booking }, "Booking cancelled");
});
