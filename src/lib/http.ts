// Tiny helpers used everywhere.
import type { Request, Response, NextFunction, RequestHandler } from "express";
import type { AuthUser } from "../types.js";

// Wrap an async route handler so thrown errors reach the error middleware
// instead of crashing the process. (Express 4 does not do this for us.)
export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

// An error that carries an HTTP status code, and optionally form field errors.
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public fields?: Record<string, string>, // which form fields are wrong, and why
  ) {
    super(message);
  }
}

// Consistent success envelope: { success, message, data }.
export function ok(res: Response, data: unknown, message = "OK", status = 200) {
  return res.status(status).json({ success: true, message, data });
}

// Narrow req.user (set by authenticate) to a non-null AuthUser for controllers.
export function requireUser(req: Request): AuthUser {
  if (!req.user) throw new ApiError(401, "You are not logged in");
  return req.user;
}
