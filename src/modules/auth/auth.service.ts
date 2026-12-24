// Auth business logic: registration, login and Google login.
// No Express objects here, so this file is easy to test and to explain.
import bcrypt from "bcryptjs";
import { OAuth2Client } from "google-auth-library";
import type { User } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { ApiError } from "../../lib/http.js";
import { signToken } from "../../lib/jwt.js";
import type { LoginInput, RegisterInput } from "../../schemas.js";
import { env } from "../../config/env.js";

const googleClient = new OAuth2Client(env.googleClientId);

// Never send the password hash back to the client.
function publicUser(user: User) {
  return { id: user.id, name: user.name, email: user.email, image: user.image, role: user.role };
}

export async function registerUser(input: RegisterInput) {
  const exists = await prisma.user.findUnique({ where: { email: input.email } });
  if (exists) throw new ApiError(409, "Check the form", { email: "This email already has an account. Log in instead." });

  const hash = await bcrypt.hash(input.password, 10); // store the hash, never the plain password

  const user = await prisma.user.create({
    data: { name: input.name, email: input.email, password: hash, role: input.role },
  });
  const token = signToken({ id: user.id, role: user.role });
  return { user: publicUser(user), token };
}

export async function loginUser(input: LoginInput) {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  // Same message whether the email or the password is wrong -> no account guessing.
  if (!user || !user.password) throw new ApiError(401, "Invalid email or password");
  if (user.isBlocked) throw new ApiError(403, "Your account is blocked");

  const match = await bcrypt.compare(input.password, user.password);
  if (!match) throw new ApiError(401, "Invalid email or password");

  const token = signToken({ id: user.id, role: user.role });
  return { user: publicUser(user), token };
}

// Google signs the person in and sends us an ID token.
// We check that Google really signed it, then create the account on first sign-in.
export async function googleLogin(input: { credential: string }) {
  const ticket = await googleClient
    .verifyIdToken({ idToken: input.credential, audience: env.googleClientId })
    .catch((err: Error) => {
      console.error("Google token refused:", err.message.slice(0, 80)); // never log the token itself
      throw new ApiError(401, "Google sign-in failed"); // forged or expired token
    });
  const payload = ticket.getPayload();
  if (!payload?.email) throw new ApiError(401, "Google sign-in failed");

  const email = payload.email.toLowerCase(); // same rule as registerSchema
  let user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    user = await prisma.user.create({
      data: {
        name: payload.name || payload.email,
        email,
        image: payload.picture,
        googleId: payload.sub,
        role: "USER",
      },
    });
  }
  if (user.isBlocked) throw new ApiError(403, "Your account is blocked");

  const token = signToken({ id: user.id, role: user.role });
  return { user: publicUser(user), token };
}
