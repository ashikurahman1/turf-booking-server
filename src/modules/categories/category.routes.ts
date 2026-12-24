// Category routes mounted at /api/categories
import { Router } from "express";
import { authenticate, requireRole } from "../../middleware/auth.js";
import { list, create, update, remove } from "./category.controller.js";

const router = Router();

router.get("/", list); // public

router.post("/", authenticate, requireRole("ADMIN"), create);
router.patch("/:id", authenticate, requireRole("ADMIN"), update);
router.delete("/:id", authenticate, requireRole("ADMIN"), remove);

export default router;
