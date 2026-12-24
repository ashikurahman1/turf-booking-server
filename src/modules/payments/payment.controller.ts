// HTTP layer for payments.
import { asyncHandler, ok, requireUser } from "../../lib/http.js";
import { paymentSchema } from "../../schemas.js";
import * as service from "./payment.service.js";

export const checkout = asyncHandler(async (req, res) => {
  const { bookingId } = paymentSchema.parse(req.body);
  const result = await service.createCheckout(requireUser(req), bookingId);
  ok(res, result, "Checkout session created");
});

export const verify = asyncHandler(async (req, res) => {
  const { bookingId } = paymentSchema.parse(req.body);
  const booking = await service.verifyPayment(requireUser(req), bookingId);
  ok(res, { booking }, "Payment verified");
});

export const all = asyncHandler(async (_req, res) => {
  const payments = await service.allPayments();
  ok(res, { payments }, "OK");
});
