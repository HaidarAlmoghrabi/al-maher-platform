import { describe, expect, it } from "vitest";
import jwt from "jsonwebtoken";
import { createAccessToken, createRefreshToken, hashPassword, verifyPassword } from "../src/auth";

describe("password hashing", () => {
  it("uses a one-way hash that verifies the original password only", async () => {
    const hash = await hashPassword("StrongTestPass123!");
    expect(hash).not.toBe("StrongTestPass123!");
    await expect(verifyPassword(hash, "StrongTestPass123!")).resolves.toBe(true);
    await expect(verifyPassword(hash, "wrong-password")).resolves.toBe(false);
  });

  it("issues signed access and refresh tokens with distinct secrets and session ids", () => {
    const user = { id: "00000000-0000-4000-8000-000000000001", role: "STUDENT" as const, circleId: null };
    const access = jwt.verify(createAccessToken(user), process.env.JWT_ACCESS_SECRET!);
    const refresh = jwt.verify(createRefreshToken(user, "00000000-0000-4000-8000-000000000002"), process.env.JWT_REFRESH_SECRET!) as jwt.JwtPayload;
    expect(access).toMatchObject({ id: user.id, role: user.role });
    expect(refresh.sessionId).toBe("00000000-0000-4000-8000-000000000002");
    expect(() => jwt.verify(createRefreshToken(user, "00000000-0000-4000-8000-000000000002"), process.env.JWT_ACCESS_SECRET!)).toThrow();
  });
});
