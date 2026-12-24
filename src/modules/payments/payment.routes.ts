// Payment routes mounted at /api/payments
import { Router } from "express";
import { authenticate, requireRole } from "../../middleware/auth.js";
import { checkout, verify, all } from "./payment.controller.js";

const router = Router();

router.post("/checkout", authenticate, checkout); // start paying for a booking
router.post("/verify", authenticate, verify); // server confirms with Stripe
router.get("/", authenticate, requireRole("ADMIN"), all); // admin: all payments

export default router;
