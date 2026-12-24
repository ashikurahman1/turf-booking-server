// HTTP layer for auth: validate input, call the service, set the cookie.
import { env } from "../../config/env.js";
import { ApiError, asyncHandler, ok, requireUser } from "../../lib/http.js";
import { clearLoginCookie, setLoginCookie } from "../../lib/jwt.js";
import { googleReturnSchema, loginSchema, registerSchema } from "../../schemas.js";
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

// Google sends the whole browser here, so the answer is a page to open, not JSON.
export const googleReturn = asyncHandler(async (req, res) => {
  // Without our real client id every Google token is refused, so say it plainly.
  if (!env.googleClientId.endsWith(".apps.googleusercontent.com")) {
    console.error("GOOGLE_CLIENT_ID is missing or wrong");
    return res.redirect(303, `${env.clientUrl}/login?google=setup`);
  }

  try {
    const input = googleReturnSchema.parse(req.body);
    // Google puts the same value in a cookie and in the form. Another site cannot
    // read or set our cookie, so a form it posts will not match.
    if (req.cookies.g_csrf_token !== input.g_csrf_token)
      throw new ApiError(400, "The form does not match our cookie");

    const { token } = await googleLogin(input);
    setLoginCookie(res, token);
    res.redirect(303, env.clientUrl + input.state);
  } catch (err) {
    const problem = err instanceof ApiError && err.status === 403 ? "blocked" : "failed";
    console.error("Google sign-in:", err instanceof ApiError ? err.message : err);
    res.redirect(303, `${env.clientUrl}/login?google=${problem}`);
  }
});

export const logout = asyncHandler(async (_req, res) => {
  clearLoginCookie(res);
  ok(res, null, "Logged out");
});

// Returns the logged-in user. The frontend calls this to restore the session.
export const me = asyncHandler(async (req, res) => {
  ok(res, { user: requireUser(req) }, "OK");
});
