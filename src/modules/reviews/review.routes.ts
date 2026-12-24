// Review routes mounted at /api/reviews
// (Reviews for a turf are returned inside GET /api/turfs/:id.)
import { Router } from "express";
import { authenticate } from "../../middleware/auth.js";
import { create, update, remove, mine } from "./review.controller.js";

const router = Router();

router.post("/", authenticate, create); // a player reviews a turf they played on
router.get("/mine", authenticate, mine);
router.patch("/:id", authenticate, update); // author only
router.delete("/:id", authenticate, remove); // author or admin

export default router;
