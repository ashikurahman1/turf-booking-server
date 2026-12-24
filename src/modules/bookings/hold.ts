// A new booking holds its hour while the player pays. If the payment does not
// arrive in time, the hour goes back on sale.
import type { Booking, Payment } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { stripe } from "../../lib/stripe.js";

const HOLD_MINUTES = 15;

export function holdUntil(booking: Booking) {
  return new Date(booking.createdAt.getTime() + HOLD_MINUTES * 60_000);
}

// Record a payment that Stripe confirmed. Only a PENDING booking can become PAID.
export async function markPaid(bookingId: string) {
  await prisma.$transaction([
    prisma.payment.update({ where: { bookingId }, data: { status: "PAID" } }),
    prisma.booking.updateMany({
      where: { id: bookingId, status: "PENDING" },
      data: { status: "PAID" },
    }),
  ]);
}

// Close the booking's Stripe page so nobody can pay for an hour that is gone.
// Returns true when the player had already paid; the booking is then kept.
export async function closeCheckout(booking: Booking & { payment: Payment | null }) {
  const sessionId = booking.payment?.transactionId;
  if (!sessionId) return false; // never reached the payment page

  const session = await stripe.checkout.sessions.retrieve(sessionId);
  if (session.payment_status === "paid") {
    await markPaid(booking.id);
    return true;
  }
  if (session.status === "open") await stripe.checkout.sessions.expire(sessionId);
  return false;
}

// Cancel every unpaid booking whose time is up. It runs before we read or take
// hours, so no background job is needed.
export async function releaseExpiredHolds() {
  const expired = await prisma.booking.findMany({
    where: {
      status: "PENDING",
      createdAt: { lt: new Date(Date.now() - HOLD_MINUTES * 60_000) },
    },
    include: { payment: true },
  });

  for (const booking of expired) {
    try {
      if (await closeCheckout(booking)) continue;
      await prisma.booking.updateMany({
        where: { id: booking.id, status: "PENDING" },
        data: { status: "CANCELLED" },
      });
    } catch (err) {
      // Stripe did not answer. Keep the hold and try again on the next request.
      console.error(`Could not release booking ${booking.id}`, err);
    }
  }
}
