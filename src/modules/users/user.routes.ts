// User/admin routes mounted at /api/users
import { Router } from "express";
import { authenticate, requireRole } from "../../middleware/auth.js";
import { list, changeRole, setBlocked, stats } from "./user.controller.js";

const router = Router();

// Any logged-in user gets their own dashboard numbers.
router.get("/stats", authenticate, stats);

// Admin only: see all users, change a role, block a user.
router.get("/", authenticate, requireRole("ADMIN"), list);
router.patch("/:id/role", authenticate, requireRole("ADMIN"), changeRole);
router.patch("/:id/block", authenticate, requireRole("ADMIN"), setBlocked);

export default router;
