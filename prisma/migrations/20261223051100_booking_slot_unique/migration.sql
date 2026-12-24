-- No double booking: a turf cannot have two non-cancelled bookings
-- for the same date and hour. Prisma cannot express a partial unique
-- index in the schema, so it is added here by hand.
CREATE UNIQUE INDEX "booking_active_slot_unique"
ON "Booking" ("turfId", "date", "slotHour")
WHERE "status" <> 'CANCELLED';
