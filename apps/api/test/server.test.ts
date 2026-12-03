import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { app, configureRateLimiting, normalizeArabicName } from "../src/server";
import { createAccessToken } from "../src/auth";
import { UserRole } from "@prisma/client";

describe("API HTTP integration", () => {
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    configureRateLimiting();
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  });

  it("serves health and OpenAPI endpoints without database credentials", async () => {
    const health = await fetch(`${baseUrl}/health`);
    expect(health.status).toBe(200);
    await expect(health.json()).resolves.toMatchObject({ status: "ok" });

    const openapi = await fetch(`${baseUrl}/openapi.json`);
    expect(openapi.status).toBe(200);
    const specification = await openapi.json() as { openapi: string; paths: Record<string, unknown> };
    expect(specification.openapi).toBe("3.0.3");
    expect(specification.paths).toHaveProperty("/auth/refresh");
    expect(specification.paths).toHaveProperty("/attendance");
    expect(specification.paths).toHaveProperty("/api/app-version");

    const appVersion = await fetch(`${baseUrl}/api/app-version`);
    expect(appVersion.status).toBe(200);
    await expect(appVersion.json()).resolves.toMatchObject({
      latestVersion: "1.0.0",
      downloadUrl: "",
      forceUpdate: false,
    });
  });

  it("serves fast health routes and CORS preflight without hanging", async () => {
    const root = await fetch(`${baseUrl}/`);
    expect(root.status).toBe(200);
    await expect(root.json()).resolves.toEqual({ status: "ok" });

    const health = await fetch(`${baseUrl}/health`);
    expect(health.status).toBe(200);
    await expect(health.json()).resolves.toEqual({ status: "ok" });

    const preflight = await fetch(`${baseUrl}/auth/login`, {
      method: "OPTIONS",
      headers: {
        Origin: "https://al-maher-web.onrender.com",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type",
      },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-origin"))
      .toBe("https://al-maher-web.onrender.com");

    const login = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://al-maher-web.onrender.com",
      },
      body: "{}",
    });
    expect(login.status).toBe(400);
  });

  it("rate limits unauthenticated student login attempts", async () => {
    let response: Response | undefined;
    for (let attempt = 0; attempt < 11; attempt++) {
      response = await fetch(`${baseUrl}/api/auth/student-login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
    }
    expect(response?.status).toBe(429);
  });

  it("normalizes Arabic student names for smart matching", () => {
    expect(normalizeArabicName("  أَحْمَد   آدَم  "))
      .toBe(normalizeArabicName("احمد ادم"));
    expect(normalizeArabicName("فاطمة")).toBe(normalizeArabicName("فاطمه"));
  });

  it("denies students every administrative create route before database access", async () => {
    const token = createAccessToken({
      id: "00000000-0000-4000-8000-000000000001",
      role: UserRole.STUDENT,
      circleId: "00000000-0000-4000-8000-000000000002",
    });
    for (const path of ["/lessons", "/announcements", "/users", "/wisdom"]) {
      const response = await fetch(`${baseUrl}${path}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: "{}",
      });
      expect(response.status, path).toBe(403);
    }
    const lessonId = "00000000-0000-4000-8000-000000000003";
    const submissions = await fetch(`${baseUrl}/lessons/${lessonId}/submissions`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(submissions.status).toBe(403);

    const oversizedAudio = await fetch(`${baseUrl}/uploads/presign`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ contentType: "audio/webm", contentLength: 5 * 1024 * 1024 + 1 }),
    });
    expect(oversizedAudio.status).toBe(413);
  });

  it("allows only students to record lesson completion", async () => {
    const token = createAccessToken({
      id: "00000000-0000-4000-8000-000000000004",
      role: UserRole.SUPERVISOR,
      circleId: "00000000-0000-4000-8000-000000000002",
    });
    const response = await fetch(
      `${baseUrl}/lessons/00000000-0000-4000-8000-000000000003/complete`,
      { method: "POST", headers: { Authorization: `Bearer ${token}` } },
    );
    expect(response.status).toBe(403);
  });
});
