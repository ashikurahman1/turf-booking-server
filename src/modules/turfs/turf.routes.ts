// Turf routes mounted at /api/turfs
import { Router } from "express";
import { authenticate, requireRole } from "../../middleware/auth.js";
import { list, getOne, create, update, remove, mine } from "./turf.controller.js";

const router = Router();

// Public: anyone can browse and open a turf.
router.get("/", list);

// Owner's own turfs (place before "/:id" so "mine" is not read as an id).
router.get("/mine/list", authenticate, requireRole("OWNER", "ADMIN"), mine);

router.get("/:id", getOne);

// Only an owner or admin can create or change turfs.
router.post("/", authenticate, requireRole("OWNER", "ADMIN"), create);
router.patch("/:id", authenticate, requireRole("OWNER", "ADMIN"), update);
router.delete("/:id", authenticate, requireRole("OWNER", "ADMIN"), remove);

export default router;
