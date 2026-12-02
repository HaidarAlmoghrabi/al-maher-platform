import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { app, configureRateLimiting, normalizeArabicName } from "../src/server";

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

  it("normalizes Arabic student names for smart matching", () => {
    expect(normalizeArabicName("  أَحْمَد   آدَم  "))
      .toBe(normalizeArabicName("احمد ادم"));
    expect(normalizeArabicName("فاطمة")).toBe(normalizeArabicName("فاطمه"));
  });
});
