// Login token and cookie: everything about them is in this one file, so the
// rest of the code never repeats the secret or the options.
import type { Response } from "express";
import jwt from "jsonwebtoken";
import { Role } from "@prisma/client";
import { z } from "zod";
import { env } from "../config/env.js";

// The token and its cookie end together, because both use this number.
const LOGIN_SECONDS = 7 * 24 * 60 * 60; // 7 days

const tokenPayload = z.object({ id: z.string().uuid(), role: z.nativeEnum(Role) });
export type TokenPayload = z.infer<typeof tokenPayload>;

// Put only the user id and role in the token. Never put the password:
// a token is signed, not hidden, so anyone who holds it can read it.
export function signToken(payload: TokenPayload): string {
  return jwt.sign(payload, env.jwtSecret, { algorithm: "HS256", expiresIn: LOGIN_SECONDS });
}

// Throws if the token is forged, expired, or does not hold what we put in it.
export function verifyToken(token: string): TokenPayload {
  return tokenPayload.parse(jwt.verify(token, env.jwtSecret, { algorithms: ["HS256"] }));
}

export const cookieName = "token";
const cookieOptions = {
  httpOnly: true, // JavaScript in the browser cannot read it -> safer against XSS
  secure: env.isProd, // only sent over HTTPS in production
  sameSite: "lax", // other sites cannot send it with their own requests (CSRF)
} as const;

export function setLoginCookie(res: Response, token: string) {
  res.cookie(cookieName, token, { ...cookieOptions, maxAge: LOGIN_SECONDS * 1000 });
}

// The browser removes a cookie only when the options match the ones it was set with.
export function clearLoginCookie(res: Response) {
  res.clearCookie(cookieName, cookieOptions);
}
