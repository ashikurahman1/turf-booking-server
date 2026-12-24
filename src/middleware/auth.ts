// Authentication and authorization middleware.
//
// authenticate -> proves WHO you are (valid, non-expired JWT, not blocked).
// requireRole  -> proves you are ALLOWED (your role is in the allowed list).
import type { Request, RequestHandler } from "express";
import type { Role } from "@prisma/client";
import { verifyToken, cookieName } from "../lib/jwt.js";
import { ApiError, asyncHandler } from "../lib/http.js";
import { prisma } from "../lib/prisma.js";

// The JWT arrives only in the httpOnly cookie, which browser code cannot read.
function readToken(req: Request): string | null {
  return (req.cookies as Record<string, string>)[cookieName] ?? null;
}

export const authenticate: RequestHandler = asyncHandler(async (req, _res, next) => {
  const token = readToken(req);
  if (!token) throw new ApiError(401, "You are not logged in");

  let payload;
  try {
    payload = verifyToken(token); // { id, role }
  } catch {
    throw new ApiError(401, "Session expired, please log in again");
  }

  // Re-read the user so a changed role or a block takes effect immediately,
  // even with a still-valid token.
  const user = await prisma.user.findUnique({ where: { id: payload.id } });
  if (!user) throw new ApiError(401, "User no longer exists");
  if (user.isBlocked) throw new ApiError(403, "Your account is blocked");

  req.user = { id: user.id, role: user.role, name: user.name, email: user.email };
  next();
});

// Allow only the listed roles. Use after authenticate.
export const requireRole =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.user) return next(new ApiError(401, "You are not logged in"));
    if (!roles.includes(req.user.role))
      return next(new ApiError(403, "You do not have permission for this action"));
    next();
  };
