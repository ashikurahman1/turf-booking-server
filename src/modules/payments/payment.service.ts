// Payment logic using Stripe Checkout in test (sandbox) mode.
//
// 1. createCheckout -> make a Stripe Checkout Session, save a PENDING payment,
//    and send the user to Stripe's hosted page.
// 2. The user pays and is redirected back to the client.
// 3. verifyPayment -> the SERVER asks Stripe whether the session is really paid,
//    and only then marks the booking PAID. The client is never trusted.
import { prisma } from "../../lib/prisma.js";
import { ApiError } from "../../lib/http.js";
import { env } from "../../config/env.js";
import { stripe } from "../../lib/stripe.js";
import type { AuthUser } from "../../types.js";
import { closeCheckout, markPaid, releaseExpiredHolds } from "../bookings/hold.js";

export async function createCheckout(user: AuthUser, bookingId: string) {
  await releaseExpiredHolds();
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { turf: { select: { name: true } }, payment: true },
  });
  if (!booking) throw new ApiError(404, "Booking not found");
  if (booking.userId !== user.id) throw new ApiError(403, "This is not your booking");
  if (booking.status === "CANCELLED")
    throw new ApiError(409, "This booking has expired or was cancelled. Please book the hour again.");
  if (booking.status !== "PENDING") throw new ApiError(409, "This booking is already paid");
  // Close an older payment page first, so one booking can never be paid twice.
  if (await closeCheckout(booking)) throw new ApiError(409, "This booking is already paid");

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    line_items: [
      {
        price_data: {
          currency: "bdt",
          product_data: {
            name: `Turf: ${booking.turf.name} (${booking.date} ${booking.slotHour}:00)`,
          },
          unit_amount: booking.amount * 100, // Stripe counts in poisha: 1 taka = 100
        },
        quantity: 1,
      },
    ],
    success_url: `${env.clientUrl}/payment/success?bookingId=${booking.id}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${env.clientUrl}/payment/cancel?bookingId=${booking.id}`,
    metadata: { bookingId: booking.id, userId: user.id },
  });

  await prisma.payment.upsert({
    where: { bookingId: booking.id },
    update: { transactionId: session.id, status: "PENDING", amount: booking.amount },
    create: {
      bookingId: booking.id,
      userId: user.id,
      amount: booking.amount,
      provider: "stripe",
      transactionId: session.id,
      status: "PENDING",
    },
  });

  return { url: session.url };
}

export async function verifyPayment(user: AuthUser, bookingId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { payment: true },
  });
  if (!booking) throw new ApiError(404, "Booking not found");
  if (booking.userId !== user.id) throw new ApiError(403, "This is not your booking");
  if (!booking.payment?.transactionId) throw new ApiError(400, "No payment to verify");

  // Already verified earlier -> return as is (safe to call twice).
  if (["PAID", "APPROVED", "COMPLETED"].includes(booking.status)) return booking;
  if (booking.status === "CANCELLED") throw new ApiError(409, "This booking was cancelled");

  // Ask Stripe directly. This is the server-side check that cannot be faked.
  const session = await stripe.checkout.sessions.retrieve(booking.payment.transactionId);
  if (session.payment_status !== "paid") throw new ApiError(402, "Payment not completed");

  await markPaid(bookingId);
  return prisma.booking.findUniqueOrThrow({ where: { id: bookingId } });
}

// Admin dashboard: every payment with who paid and for which turf.
export async function allPayments() {
  return prisma.payment.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      user: { select: { name: true, email: true } },
      booking: { select: { date: true, slotHour: true, turf: { select: { name: true } } } },
    },
  });
}
