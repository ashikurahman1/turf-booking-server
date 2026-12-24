// Auth routes mounted at /api/auth
import { Router } from "express";
import { authenticate } from "../../middleware/auth.js";
import { register, login, google, googleReturn, logout, me } from "./auth.controller.js";

const router = Router();

router.post("/register", register); // public
router.post("/login", login); // public
router.post("/google", google); // public
router.post("/google/return", googleReturn); // public: Google sends the browser here
router.post("/logout", logout); // public (clears the cookie)
router.get("/me", authenticate, me); // private: needs a valid token

export default router;
