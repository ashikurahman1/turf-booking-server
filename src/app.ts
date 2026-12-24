// Builds the Express app: middleware order, routes, then error handling.
// Kept separate from server.ts so it can be imported in tests without a port.
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { env } from "./config/env.js";
import { apiRouter } from "./routes.js";
import { notFound, errorHandler } from "./middleware/error.js";
import { ok } from "./lib/http.js";

export function createApp() {
  const app = express();

  // Allow the deployed client to call the API and send its cookie.
  app.use(cors({ origin: env.clientUrl, credentials: true }));
  app.use(express.json()); // parse JSON request bodies
  app.use(express.urlencoded({ extended: false })); // parse the form Google posts after a sign-in
  app.use(cookieParser()); // read the token cookie

  app.get("/", (_req, res) => ok(res, { name: "Turf Booking API" }, "API is running"));

  app.use("/api", apiRouter);

  app.use(notFound); // unknown route -> 404
  app.use(errorHandler); // any thrown error -> clean JSON

  return app;
}
