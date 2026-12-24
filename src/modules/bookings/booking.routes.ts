// Booking routes mounted at /api/bookings
import { Router } from "express";
import { authenticate, requireRole } from "../../middleware/auth.js";
import {
  availability,
  create,
  mine,
  forOwner,
  approve,
  complete,
  cancel,
} from "./booking.controller.js";

const router = Router();

router.get("/availability", availability); // public: which hours are taken

router.post("/", authenticate, create); // any logged-in user books
router.get("/mine", authenticate, mine); // my bookings (USER dashboard)
router.get("/owner", authenticate, requireRole("OWNER", "ADMIN"), forOwner); // owner dashboard

router.patch("/:id/approve", authenticate, requireRole("OWNER", "ADMIN"), approve);
router.patch("/:id/complete", authenticate, requireRole("OWNER", "ADMIN"), complete);
router.patch("/:id/cancel", authenticate, cancel); // booker, owner or admin

export default router;
