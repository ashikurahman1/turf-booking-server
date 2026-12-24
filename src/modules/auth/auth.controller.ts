// HTTP layer for auth: validate input, call the service, set the cookie.
import { asyncHandler, ok, requireUser } from "../../lib/http.js";
import { clearLoginCookie, setLoginCookie } from "../../lib/jwt.js";
import { googleSchema, loginSchema, registerSchema } from "../../schemas.js";
import { registerUser, loginUser, googleLogin } from "./auth.service.js";

export const register = asyncHandler(async (req, res) => {
  const input = registerSchema.parse(req.body);
  const { user, token } = await registerUser(input);
  setLoginCookie(res, token);
  ok(res, { user }, "Registered successfully", 201);
});

export const login = asyncHandler(async (req, res) => {
  const input = loginSchema.parse(req.body);
  const { user, token } = await loginUser(input);
  setLoginCookie(res, token);
  ok(res, { user }, "Logged in successfully");
});

export const google = asyncHandler(async (req, res) => {
  const input = googleSchema.parse(req.body);
  const { user, token } = await googleLogin(input);
  setLoginCookie(res, token);
  ok(res, { user }, "Logged in with Google");
});

export const logout = asyncHandler(async (_req, res) => {
  clearLoginCookie(res);
  ok(res, null, "Logged out");
});

// Returns the logged-in user. The frontend calls this to restore the session.
export const me = asyncHandler(async (req, res) => {
  ok(res, { user: requireUser(req) }, "OK");
});
