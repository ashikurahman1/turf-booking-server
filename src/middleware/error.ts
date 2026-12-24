// One place that turns any thrown error into a clean JSON response.
// Must be registered LAST, after all routes.
import type { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import { ApiError } from "../lib/http.js";

export function notFound(_req: Request, res: Response) {
  res.status(404).json({ success: false, message: "Route not found" });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
) {
  // Bad input -> 422, with one message per field so a form can show each one
  // next to the right input.
  if (err instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const issue of err.issues) fields[issue.path.join(".")] ??= issue.message;
    return res.status(422).json({ success: false, message: err.issues[0].message, fields });
  }

  // The body was not valid JSON, or was too large (thrown by express.json).
  const status4xx = (err as { type?: string; status?: number }).type && (err as { status?: number }).status;
  if (status4xx && status4xx < 500)
    return res.status(status4xx).json({ success: false, message: "The request could not be read" });

  // Prisma unique-constraint violation (e.g. duplicate email or booked slot).
  if ((err as { code?: string }).code === "P2002") {
    return res.status(409).json({ success: false, message: "This already exists" });
  }

  const status = err instanceof ApiError ? err.status : 500;
  const message = status === 500 ? "Something went wrong" : (err as Error).message;
  if (status === 500) console.error(err); // log real bugs, hide details from the client
  res
    .status(status)
    .json({ success: false, message, fields: err instanceof ApiError ? err.fields : undefined });
}
