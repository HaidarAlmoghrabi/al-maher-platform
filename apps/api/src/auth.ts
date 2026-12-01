import argon2 from "argon2";
import jwt, { type JwtPayload } from "jsonwebtoken";
import type { NextFunction, Request, Response } from "express";
import { UserRole } from "@prisma/client";
import { config } from "./config";

export interface AuthUser {
  id: string;
  role: UserRole;
  circleId: string | null;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthUser;
    }
  }
}

export const hashPassword = (password: string): Promise<string> =>
  argon2.hash(password, { type: argon2.argon2id });

export const verifyPassword = (hash: string, password: string): Promise<boolean> =>
  argon2.verify(hash, password);

export function createAccessToken(user: AuthUser): string {
  return jwt.sign(user, config.JWT_ACCESS_SECRET, { expiresIn: config.JWT_ACCESS_TTL as jwt.SignOptions["expiresIn"] });
}

export function createRefreshToken(user: AuthUser, sessionId: string): string {
  return jwt.sign(
    { ...user, sessionId },
    config.JWT_REFRESH_SECRET,
    { expiresIn: config.JWT_REFRESH_TTL as jwt.SignOptions["expiresIn"] },
  );
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authorization = req.headers.authorization;
  if (!authorization?.startsWith("Bearer ")) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  try {
    const payload = jwt.verify(
      authorization.slice(7),
      config.JWT_ACCESS_SECRET,
    ) as JwtPayload & AuthUser;
    if (!payload.id || !payload.role) {
      res.status(401).json({ error: "Invalid access token" });
      return;
    }
    req.authUser = { id: payload.id, role: payload.role, circleId: payload.circleId ?? null };
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired access token" });
  }
}

export function allowRoles(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.authUser || !roles.includes(req.authUser.role)) {
      res.status(403).json({ error: "Insufficient permissions" });
      return;
    }
    next();
  };
}
