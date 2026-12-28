import type { RequestHandler } from "express";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { env } from "../config/env.js";
import { User, type Role } from "../modules/user/user.model.js";
import { AppError } from "../utils/http.js";

declare global {
  namespace Express {
    interface Request {
      user: { id: string; name: string; email: string; role: Role };
    }
  }
}

// Public keys published by Better Auth's JWT plugin on the Next.js app
const jwks = createRemoteJWKSet(new URL(`${env.clientUrl}/api/auth/jwks`));

export const authenticate: RequestHandler = async (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) throw new AppError(401, "Please log in to continue");

  let userId: string;
  try {
    const { payload } = await jwtVerify(header.slice(7), jwks, {
      issuer: env.clientUrl,
      audience: env.clientUrl,
    });
    userId = String(payload.sub);
  } catch {
    throw new AppError(401, "Your session is invalid or expired");
  }

  // Role and status come from the database, so changes apply immediately
  const user = await User.findById(userId).lean();
  if (!user) throw new AppError(401, "Account not found");
  if (user.status === "inactive") throw new AppError(403, "Your account has been deactivated");

  req.user = { id: String(user._id), name: user.name, email: user.email, role: user.role ?? "customer" };
  next();
};

export const authorize =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!roles.includes(req.user.role)) throw new AppError(403, "You do not have permission to do this");
    next();
  };
