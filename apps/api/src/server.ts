import "dotenv/config";
import express, { type NextFunction, type Request, type Response } from "express";
import { createHash, randomUUID } from "node:crypto";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { RedisStore, type RedisReply } from "rate-limit-redis";
import Redis from "ioredis";
import { Prisma, PrismaClient, UserRole, LessonStatus, LessonType, LessonAudience, SubmissionStatus, AttendanceStatus, AnnouncementAudience } from "@prisma/client";
import { z } from "zod";
import jwt, { type JwtPayload } from "jsonwebtoken";
import swaggerUi from "swagger-ui-express";
import { config } from "./config";
import { allowRoles, createAccessToken, createRefreshToken, hashPassword, requireAuth, verifyPassword } from "./auth";
import { createDownloadUrl, createUploadUrl, objectExists } from "./storage";

const prisma = new PrismaClient();
export const redis: Redis | null = config.REDIS_URL
  ? new Redis(config.REDIS_URL, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      connectTimeout: 5_000,
      retryStrategy: () => null,
    })
  : null;

if (redis) {
  redis.on("error", (error: unknown) => {
    console.error("Redis connection unavailable; continuing without Redis:", error);
  });
}

export async function connectRedis(): Promise<void> {
  if (!redis ||
      redis.status === "ready" ||
      redis.status === "connecting" ||
      redis.status === "reconnecting") {
    return;
  }
  try {
    void redis.connect().catch((error: unknown) => {
      console.error("Redis startup failed; using in-memory fallback:", error);
    });
  } catch (error: unknown) {
    console.error("Redis startup failed; using in-memory fallback:", error);
  }
}

const createLimiterStore = (prefix: string) => process.env.NODE_ENV === "test" || !redis || redis.status !== "ready"
  ? undefined
  : new RedisStore({
      prefix: `al-maher:rate-limit:${prefix}:`,
      sendCommand: async (...args: string[]): Promise<RedisReply> => {
        const [command, ...parameters] = args;
        const reply: unknown = await redis.call(command, ...parameters);
        if (typeof reply === "string" || typeof reply === "number" || typeof reply === "boolean") {
          return reply;
        }
        if (Array.isArray(reply)) {
          return reply.map((item: unknown) => {
            if (typeof item !== "string" && typeof item !== "number" && typeof item !== "boolean") {
              throw new Error("Redis rate-limit command returned an unsupported value");
            }
            return item;
          });
        }
        throw new Error("Redis rate-limit command returned an unsupported value");
      },
    });
const app = express();
app.disable("x-powered-by");

app.use((req, res, next) => {
  const startedAt = process.hrtime.bigint();
  res.on("finish", () => {
    const elapsedMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    console.log(`${req.method} ${req.originalUrl} -> ${res.statusCode} in ${elapsedMs.toFixed(1)}ms`);
  });
  next();
});

// Render and load balancers must receive a response before Redis/CORS/DB middleware.
app.get("/", (_req, res) => res.status(200).json({ status: "ok" }));
app.get("/health", (_req, res) => res.status(200).json({ status: "ok" }));

app.use(helmet());
const allowedOrigins = config.WEB_ORIGIN
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
if (!allowedOrigins.includes("https://al-maher-web.onrender.com")) {
  allowedOrigins.push("https://al-maher-web.onrender.com");
}
app.use(cors({
  credentials: true,
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin) || allowedOrigins.includes("*")) {
      callback(null, true);
      return;
    }
    callback(new Error("Origin is not allowed by CORS"));
  },
}));
app.use(express.json({ limit: "1mb" }));
export function configureRateLimiting(): void {
  if (rateLimitingConfigured) return;
  rateLimitingConfigured = true;
  app.use("/auth/login", rateLimit({
    windowMs: 15 * 60_000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    store: createLimiterStore("login"),
  }));
  app.use("/api/auth/student-login", rateLimit({
    windowMs: 15 * 60_000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    store: createLimiterStore("student-login"),
  }));
  app.use("/auth/refresh", rateLimit({
    windowMs: 60_000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
    store: createLimiterStore("refresh"),
  }));
}
let rateLimitingConfigured = false;
configureRateLimiting();

const asyncRoute = (handler: (req: Request, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => { void handler(req, res).catch(next); };
const pagination = (req: Request) => {
  const { page, limit } = z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }).parse(req.query);
  return { skip: (page - 1) * limit, take: limit, page, limit };
};
function addSixMonths(date: Date): Date {
  const result = new Date(date);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + 6);
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}
const openApi = {
  openapi: "3.0.3",
  info: { title: "Al-Maher bil-Quran API", version: "1.0.0" },
  servers: [{ url: `http://localhost:${config.PORT}` }],
  components: { securitySchemes: { bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" } } },
  paths: {
    "/health": { get: { summary: "Health check", responses: { "200": { description: "OK" } } } },
    "/api/app-version": { get: { summary: "Get the latest mobile app release", responses: { "200": { description: "Version policy and download URL" } } } },
    "/auth/login": { post: { summary: "Login using username and password", responses: { "200": { description: "JWT access token" } } } },
    "/api/auth/student-login": { post: { summary: "Student login using full name and mosque ID", responses: { "200": { description: "JWT and student profile" } } } },
    "/public/lessons": { get: { summary: "List published lessons addressed to all students", responses: { "200": { description: "Paginated public lessons" } } } },
    "/public/announcements": { get: { summary: "List public announcements", responses: { "200": { description: "Paginated public announcements" } } } },
    "/public/wisdom/today": { get: { summary: "Get today's public wisdom", responses: { "200": { description: "Daily wisdom or null" } } } },
    "/auth/refresh": { post: { summary: "Rotate refresh token and issue new access token", responses: { "200": { description: "Token pair" } } } },
    "/auth/logout": { post: { summary: "Revoke a refresh token", security: [{ bearerAuth: [] }], responses: { "204": { description: "Session revoked" } } } },
    "/levels": { get: { summary: "List levels", security: [{ bearerAuth: [] }], responses: { "200": { description: "Paginated levels" } } }, post: { summary: "Create a level (admin)", security: [{ bearerAuth: [] }], responses: { "201": { description: "Created" } } } },
    "/levels/{id}": { patch: { summary: "Update a level (admin)", security: [{ bearerAuth: [] }], responses: { "200": { description: "Updated" } } } },
    "/circles": { get: { summary: "List circles in the caller's scope", security: [{ bearerAuth: [] }], responses: { "200": { description: "Paginated circles" } } }, post: { summary: "Create a circle (admin)", security: [{ bearerAuth: [] }], responses: { "201": { description: "Created" } } } },
    "/circles/{id}": { patch: { summary: "Update a circle (admin)", security: [{ bearerAuth: [] }], responses: { "200": { description: "Updated" } } } },
    "/users": { get: { summary: "List students in the caller's scope", security: [{ bearerAuth: [] }], responses: { "200": { description: "Paginated users" } } }, post: { summary: "Create a student or supervisor account", security: [{ bearerAuth: [] }], responses: { "201": { description: "Created" } } } },
    "/users/{id}/status": { patch: { summary: "Enable or disable a supervisor account (admin)", security: [{ bearerAuth: [] }], responses: { "200": { description: "Updated" } } } },
    "/users/{id}/password": { patch: { summary: "Change a lower-level account password (super admin)", security: [{ bearerAuth: [] }], responses: { "200": { description: "Password changed" } } } },
    "/lessons": { get: { summary: "List lessons with pagination", security: [{ bearerAuth: [] }], responses: { "200": { description: "Lessons" } } } },
    "/lessons/{id}/complete": { post: { summary: "Mark a published lesson as read (student)", security: [{ bearerAuth: [] }], responses: { "200": { description: "Progress saved" }, "403": { description: "Student role required" } } } },
    "/lessons/{id}/audio": { post: { summary: "Attach a student's uploaded lesson recording", security: [{ bearerAuth: [] }], responses: { "201": { description: "Recording submitted" }, "413": { description: "Recording exceeds 5 MB" } } } },
    "/lessons/{id}/submissions": { get: { summary: "List completion and audio submissions for a lesson", security: [{ bearerAuth: [] }], responses: { "200": { description: "Lesson submissions" }, "403": { description: "Supervisor or admin role required" } } } },
    "/uploads/presign": { post: { summary: "Create a short-lived media upload URL", security: [{ bearerAuth: [] }], responses: { "200": { description: "Upload key and URL" } } } },
    "/media/playback-url": { get: { summary: "Create a short-lived URL for a visible lesson video", security: [{ bearerAuth: [] }], responses: { "200": { description: "Video URL" } } } },
    "/submissions": { get: { summary: "List audio submissions by role", security: [{ bearerAuth: [] }], responses: { "200": { description: "Paginated submissions" } } }, post: { summary: "Submit recitation audio", security: [{ bearerAuth: [] }], responses: { "201": { description: "Submission created" } } } },
    "/submissions/{id}/review": { patch: { summary: "Review audio submission", security: [{ bearerAuth: [] }], responses: { "200": { description: "Submission reviewed" } } } },
    "/submissions/{id}/archive": { patch: { summary: "Archive an audio submission", security: [{ bearerAuth: [] }], responses: { "200": { description: "Submission archived" } } } },
    "/media/submission-playback-url": { get: { summary: "Create a short-lived URL for an authorized recording", security: [{ bearerAuth: [] }], responses: { "200": { description: "Audio URL" } } } },
    "/attendance": { post: { summary: "Record a circle attendance", security: [{ bearerAuth: [] }], responses: { "201": { description: "Recorded" } } } },
    "/announcements": { get: { summary: "List visible announcements", security: [{ bearerAuth: [] }], responses: { "200": { description: "Paginated announcements" } } }, post: { summary: "Publish or schedule an announcement", security: [{ bearerAuth: [] }], responses: { "201": { description: "Created" } } } },
    "/wisdom/today": { get: { summary: "Get today's wisdom", security: [{ bearerAuth: [] }], responses: { "200": { description: "Daily wisdom" } } } },
    "/wisdom": { post: { summary: "Create or update daily wisdom (admin)", security: [{ bearerAuth: [] }], responses: { "201": { description: "Saved" } } } },
    "/notifications/remind-thursday": { post: { summary: "Send a manual Thursday reminder", security: [{ bearerAuth: [] }], responses: { "200": { description: "Notification result" } } } },
  },
};
app.use("/docs", swaggerUi.serve, swaggerUi.setup(openApi));
app.get("/openapi.json", (_req, res) => res.json(openApi));
app.get("/api/app-version", (_req, res) => res.json({
  latestVersion: config.APP_LATEST_VERSION,
  downloadUrl: config.APP_DOWNLOAD_URL ?? "",
  forceUpdate: config.APP_FORCE_UPDATE,
}));

async function createTokenPair(user: { id: string; role: UserRole; circleId: string | null }) {
  const sessionId = randomUUID();
  const refreshToken = createRefreshToken(user, sessionId);
  const decoded = jwt.decode(refreshToken) as JwtPayload;
  await prisma.refreshSession.create({
    data: {
      id: sessionId,
      userId: user.id,
      tokenHash: createHash("sha256").update(refreshToken).digest("hex"),
      expiresAt: new Date(decoded.exp! * 1000),
    },
  });
  return { accessToken: createAccessToken(user), refreshToken };
}

export function normalizeArabicName(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/\s+/g, " ")
    .trim();
}

app.post("/auth/login", asyncRoute(async (req, res) => {
  const parsed = z.object({ username: z.string().min(1), password: z.string().min(1) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Username and password are required" });
  const user = await prisma.user.findUnique({ where: { username: parsed.data.username } });
  if (!user || !user.isActive || !(await verifyPassword(user.passwordHash, parsed.data.password))) {
    return res.status(401).json({ error: "Invalid username or password" });
  }
  const tokens = await createTokenPair({ id: user.id, role: user.role, circleId: user.circleId });
  return res.json({
    ...tokens,
    user: { id: user.id, username: user.username, fullName: user.fullName, role: user.role, circleId: user.circleId },
  });
}));
app.post("/api/auth/student-login", asyncRoute(async (req, res) => {
  const input = z.object({
    fullName: z.string().min(2).max(120),
    mosqueId: z.string().trim().min(1).max(32),
  }).parse(req.body);

  const user = await prisma.user.findFirst({
    where: {
      role: UserRole.STUDENT,
      isActive: true,
      mosqueId: input.mosqueId,
    },
    include: {
      circle: {
        include: {
          supervisor: {
            select: { id: true, fullName: true, username: true },
          },
        },
      },
    },
  });

  if (!user || normalizeArabicName(user.fullName) !== normalizeArabicName(input.fullName)) {
    return res.status(401).json({ error: "Name and mosque ID do not match" });
  }

  const tokens = await createTokenPair({
    id: user.id,
    role: user.role,
    circleId: user.circleId,
  });
  return res.json({
    ...tokens,
    user: {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      mosqueId: user.mosqueId,
      role: user.role,
      circleId: user.circleId,
      circle: user.circle,
    },
  });
}));
app.post("/auth/refresh", asyncRoute(async (req, res) => {
  const parsed = z.object({ refreshToken: z.string().min(1) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Refresh token is required" });
  let claims: JwtPayload & { id?: string; sessionId?: string };
  try {
    claims = jwt.verify(parsed.data.refreshToken, config.JWT_REFRESH_SECRET) as JwtPayload & { id?: string; sessionId?: string };
  } catch {
    return res.status(401).json({ error: "Invalid or expired refresh token" });
  }
  if (!claims.id || !claims.sessionId) return res.status(401).json({ error: "Invalid refresh token" });
  const tokenHash = createHash("sha256").update(parsed.data.refreshToken).digest("hex");
  const result = await prisma.$transaction(async (tx) => {
    const session = await tx.refreshSession.findUnique({ where: { id: claims.sessionId } });
    if (!session || session.userId !== claims.id || session.revokedAt || session.expiresAt <= new Date() || session.tokenHash !== tokenHash) return null;
    const consumed = await tx.refreshSession.updateMany({
      where: { id: session.id, revokedAt: null, tokenHash },
      data: { revokedAt: new Date() },
    });
    if (consumed.count !== 1) return null;
    const user = await tx.user.findFirst({ where: { id: claims.id, isActive: true } });
    if (!user) return null;
    const nextSessionId = randomUUID();
    const refreshToken = createRefreshToken(user, nextSessionId);
    const decoded = jwt.decode(refreshToken) as JwtPayload;
    await tx.refreshSession.create({
      data: {
        id: nextSessionId,
        userId: user.id,
        tokenHash: createHash("sha256").update(refreshToken).digest("hex"),
        expiresAt: new Date(decoded.exp! * 1000),
      },
    });
    return {
      accessToken: createAccessToken({ id: user.id, role: user.role, circleId: user.circleId }),
      refreshToken,
    };
  });
  if (!result) return res.status(401).json({ error: "Refresh token has been revoked or already used" });
  return res.json(result);
}));
app.post("/auth/logout", requireAuth, asyncRoute(async (req, res) => {
  const parsed = z.object({ refreshToken: z.string().min(1) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Refresh token is required" });
  try {
    const claims = jwt.verify(parsed.data.refreshToken, config.JWT_REFRESH_SECRET) as JwtPayload & { sessionId?: string; id?: string };
    if (claims.sessionId && claims.id === req.authUser!.id) {
      await prisma.refreshSession.updateMany({
        where: { id: claims.sessionId, userId: req.authUser!.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
  } catch {
    return res.status(401).json({ error: "Invalid refresh token" });
  }
  return res.status(204).end();
}));

app.get("/public/lessons", asyncRoute(async (req, res) => {
  const p = pagination(req);
  const where = {
    status: LessonStatus.PUBLISHED,
    audience: LessonAudience.ALL_STUDENTS,
    publishedAt: { not: null, lte: new Date() },
  };
  const [items, total] = await Promise.all([
    prisma.lesson.findMany({ where, skip: p.skip, take: p.take, orderBy: { publishedAt: "desc" } }),
    prisma.lesson.count({ where }),
  ]);
  return res.json({ items, page: p.page, limit: p.limit, total });
}));
app.get("/public/announcements", asyncRoute(async (req, res) => {
  const p = pagination(req);
  const where = {
    audience: AnnouncementAudience.ALL_STUDENTS,
    publishedAt: { not: null, lte: new Date() },
  };
  const [items, total] = await Promise.all([
    prisma.announcement.findMany({ where, skip: p.skip, take: p.take, orderBy: { publishedAt: "desc" } }),
    prisma.announcement.count({ where }),
  ]);
  return res.json({ items, page: p.page, limit: p.limit, total });
}));
app.get("/public/wisdom/today", asyncRoute(async (_req, res) => {
  const today = new Date(new Date().toLocaleDateString("en-CA", { timeZone: config.TZ }) + "T00:00:00.000Z");
  return res.json(await prisma.dailyWisdom.findUnique({ where: { date: today } }));
}));

app.use(requireAuth);
app.use(rateLimit({
  windowMs: 60_000,
  limit: config.RATE_LIMIT_PER_MINUTE,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.authUser!.id,
  store: createLimiterStore("authenticated"),
}));

app.get("/me", asyncRoute(async (req, res) => {
  const user = await prisma.user.findFirst({
    where: { id: req.authUser!.id, isActive: true },
     select: {
       id: true,
       username: true,
       fullName: true,
       mosqueId: true,
       role: true,
       circleId: true,
       circle: {
         select: {
           id: true,
           nameAr: true,
           nameEn: true,
           supervisor: { select: { id: true, fullName: true, username: true } },
         },
       },
     },
  });
  if (!user) return res.status(401).json({ error: "Account is inactive" });
  if (user.role !== UserRole.STUDENT) return res.json(user);

  const [attendanceRecords, submissions] = await Promise.all([
    prisma.attendance.findMany({
      where: { studentId: user.id },
      orderBy: { sessionDate: "desc" },
      take: 20,
      select: { status: true, sessionDate: true },
    }),
    prisma.audioSubmission.findMany({
      where: { studentId: user.id },
      orderBy: { submittedAt: "desc" },
      take: 5,
      select: {
        id: true,
        status: true,
        feedback: true,
        submittedAt: true,
        reviewedAt: true,
      },
    }),
  ]);

  return res.json({
    ...user,
    studentDashboard: {
      attendance: {
        present: attendanceRecords.filter((record) => record.status === AttendanceStatus.PRESENT).length,
        late: attendanceRecords.filter((record) => record.status === AttendanceStatus.LATE).length,
        absent: attendanceRecords.filter((record) => record.status === AttendanceStatus.ABSENT).length,
        recent: attendanceRecords.slice(0, 7),
      },
      submissions,
    },
  });
}));
app.get("/levels", asyncRoute(async (req, res) => {
  const p = pagination(req);
  const where = req.authUser?.role === UserRole.SUPER_ADMIN ? {} : { isActive: true };
  const [items, total] = await Promise.all([
    prisma.level.findMany({ where, skip: p.skip, take: p.take, orderBy: { sortOrder: "asc" }, include: { _count: { select: { circles: true } } } }),
    prisma.level.count({ where }),
  ]);
  return res.json({ items, page: p.page, limit: p.limit, total });
}));
app.post("/levels", allowRoles(UserRole.SUPER_ADMIN), asyncRoute(async (req, res) => {
  const data = z.object({ nameAr: z.string().min(1), nameEn: z.string().min(1), sortOrder: z.number().int().optional() }).parse(req.body);
  return res.status(201).json(await prisma.level.create({ data }));
}));
app.patch("/levels/:id", allowRoles(UserRole.SUPER_ADMIN), asyncRoute(async (req, res) => {
  const data = z.object({
    nameAr: z.string().min(1).optional(),
    nameEn: z.string().min(1).optional(),
    sortOrder: z.number().int().optional(),
    isActive: z.boolean().optional(),
  }).refine((value) => Object.keys(value).length > 0).parse(req.body);
  const level = await prisma.level.findUnique({ where: { id: req.params.id } });
  if (!level) return res.status(404).json({ error: "Level not found" });
  return res.json(await prisma.level.update({ where: { id: level.id }, data }));
}));
app.get("/circles", asyncRoute(async (req, res) => {
  const p = pagination(req);
  const where = req.authUser?.role === UserRole.SUPER_ADMIN
    ? {}
    : req.authUser?.role === UserRole.SUPERVISOR
      ? { supervisorId: req.authUser.id }
      : { id: req.authUser?.circleId ?? "00000000-0000-4000-8000-000000000000" };
  const [items, total] = await Promise.all([
    prisma.circle.findMany({ where, skip: p.skip, take: p.take, include: { level: true, supervisor: { select: { id: true, fullName: true } }, _count: { select: { students: true } } } }),
    prisma.circle.count({ where }),
  ]);
  return res.json({ items, page: p.page, limit: p.limit, total });
}));
app.post("/circles", allowRoles(UserRole.SUPER_ADMIN), asyncRoute(async (req, res) => {
  const data = z.object({ levelId: z.string().uuid(), supervisorId: z.string().uuid().optional(), slug: z.string().min(2), nameAr: z.string().min(1), nameEn: z.string().min(1) }).parse(req.body);
  if (data.supervisorId) {
    const supervisor = await prisma.user.findFirst({
      where: { id: data.supervisorId, role: UserRole.SUPERVISOR },
      include: { supervisedCircles: { select: { id: true } } },
    });
    if (!supervisor) return res.status(400).json({ error: "The selected supervisor account does not exist" });
    if (supervisor.supervisedCircles.length) return res.status(409).json({ error: "The selected supervisor already manages a circle" });
  }
  const circle = await prisma.$transaction(async (tx) => {
    const created = await tx.circle.create({ data });
    if (data.supervisorId) await tx.user.update({ where: { id: data.supervisorId }, data: { circleId: created.id } });
    return created;
  });
  return res.status(201).json(circle);
}));
app.patch("/circles/:id", allowRoles(UserRole.SUPER_ADMIN), asyncRoute(async (req, res) => {
  const data = z.object({
    nameAr: z.string().min(1).optional(),
    nameEn: z.string().min(1).optional(),
    levelId: z.string().uuid().optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().optional(),
  }).refine((value) => Object.keys(value).length > 0).parse(req.body);
  const circle = await prisma.circle.findUnique({ where: { id: req.params.id } });
  if (!circle) return res.status(404).json({ error: "Circle not found" });
  return res.json(await prisma.circle.update({ where: { id: circle.id }, data }));
}));

app.get("/users", allowRoles(UserRole.SUPER_ADMIN, UserRole.SUPERVISOR), asyncRoute(async (req, res) => {
  const p = pagination(req);
  const where = req.authUser?.role === UserRole.SUPER_ADMIN ? {} : { circleId: req.authUser?.circleId ?? undefined, role: UserRole.STUDENT };
  const [items, total] = await Promise.all([
    prisma.user.findMany({ where, skip: p.skip, take: p.take, orderBy: { fullName: "asc" }, select: { id: true, username: true, fullName: true, mosqueId: true, role: true, circleId: true, isActive: true, createdAt: true } }),
    prisma.user.count({ where }),
  ]);
  return res.json({ items, page: p.page, limit: p.limit, total });
}));
app.post("/users", allowRoles(UserRole.SUPER_ADMIN, UserRole.SUPERVISOR), asyncRoute(async (req, res) => {
  const input = z.object({
    username: z.string().min(3).max(64),
    fullName: z.string().min(1),
    password: z.string().min(10),
    mosqueId: z.string().trim().min(1).max(32).optional(),
    role: z.enum(["STUDENT", "SUPERVISOR"]).default("STUDENT"),
    circleId: z.string().uuid().optional(),
  }).parse(req.body);
  const circleId = req.authUser?.role === UserRole.SUPERVISOR ? req.authUser.circleId : input.circleId;
  if (!circleId && input.role === "STUDENT") return res.status(400).json({ error: "A circle is required for students" });
  if (req.authUser?.role === UserRole.SUPERVISOR && input.role !== "STUDENT") return res.status(403).json({ error: "Supervisors can only create students" });
  if (circleId && req.authUser?.role === UserRole.SUPERVISOR) {
    const circle = await prisma.circle.findFirst({ where: { id: circleId, supervisorId: req.authUser.id } });
    if (!circle) return res.status(403).json({ error: "Circle access denied" });
  }
  const user = await prisma.user.create({
    data: { username: input.username, fullName: input.fullName, mosqueId: input.role === "STUDENT" ? input.mosqueId : null, passwordHash: await hashPassword(input.password), role: input.role as UserRole, circleId },
    select: { id: true, username: true, fullName: true, mosqueId: true, role: true, circleId: true },
  });
  return res.status(201).json(user);
}));
app.patch("/users/:id/status", allowRoles(UserRole.SUPER_ADMIN), asyncRoute(async (req, res) => {
  const input = z.object({ isActive: z.boolean() }).parse(req.body);
  const user = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!user || user.role !== UserRole.SUPERVISOR) return res.status(404).json({ error: "Supervisor account not found" });
  return res.json(await prisma.user.update({
    where: { id: user.id },
    data: { isActive: input.isActive },
    select: { id: true, username: true, fullName: true, role: true, isActive: true, circleId: true },
  }));
}));
app.patch("/users/:id/profile", allowRoles(UserRole.SUPER_ADMIN, UserRole.SUPERVISOR), asyncRoute(async (req, res) => {
  const input = z.object({
    fullName: z.string().min(1).optional(),
    mosqueId: z.string().trim().min(1).max(32).optional(),
  }).refine((value) => Object.keys(value).length > 0).parse(req.body);
  const user = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!user) return res.status(404).json({ error: "Student account not found" });
  if (req.authUser?.role === UserRole.SUPERVISOR &&
      (user.role !== UserRole.STUDENT || user.circleId !== req.authUser.circleId)) {
    return res.status(403).json({ error: "Student access denied" });
  }
  return res.json(await prisma.user.update({
    where: { id: user.id },
    data: input,
    select: { id: true, username: true, fullName: true, mosqueId: true, role: true, circleId: true },
  }));
}));
app.patch("/users/:id/password", allowRoles(UserRole.SUPER_ADMIN), asyncRoute(async (req, res) => {
  const input = z.object({ password: z.string().min(10).max(128) }).parse(req.body);
  const user = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!user) return res.status(404).json({ error: "User account not found" });
  if (user.role === UserRole.SUPER_ADMIN) {
    return res.status(403).json({ error: "Only the highest administrator can change another administrator password" });
  }
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(input.password) },
    select: { id: true, username: true, fullName: true, role: true },
  });
  return res.json(updated);
}));

app.get("/lessons", asyncRoute(async (req, res) => {
  const p = pagination(req);
  const circleFilter = req.authUser?.role === UserRole.SUPER_ADMIN
    ? {}
    : req.authUser?.role === UserRole.SUPERVISOR
      ? { OR: [{ circle: { supervisorId: req.authUser.id } }, { audience: LessonAudience.ALL_STUDENTS }] }
      : { OR: [{ circleId: req.authUser?.circleId ?? undefined }, { audience: LessonAudience.ALL_STUDENTS }] };
  const where = { status: LessonStatus.PUBLISHED, ...circleFilter };
  const [items, total] = await Promise.all([
    prisma.lesson.findMany({
      where,
      skip: p.skip,
      take: p.take,
      orderBy: { publishedAt: "desc" },
      include: { circle: true, progress: { where: { studentId: req.authUser!.id } } },
    }),
    prisma.lesson.count({ where }),
  ]);
  return res.json({ items, page: p.page, limit: p.limit, total });
}));
app.post("/lessons/:id/complete", allowRoles(UserRole.STUDENT), asyncRoute(async (req, res) => {
  const lesson = await prisma.lesson.findFirst({
    where: {
      id: req.params.id,
      status: LessonStatus.PUBLISHED,
      OR: [
        { audience: LessonAudience.ALL_STUDENTS },
        ...(req.authUser?.circleId ? [{ circleId: req.authUser.circleId }] : []),
      ],
    },
    select: { id: true },
  });
  if (!lesson) return res.status(404).json({ error: "Lesson not found" });
  const completedAt = new Date();
  return res.json(await prisma.studentLessonProgress.upsert({
    where: { lessonId_studentId: { lessonId: lesson.id, studentId: req.authUser!.id } },
    create: { lessonId: lesson.id, studentId: req.authUser!.id, isCompleted: true, completedAt },
    update: { isCompleted: true, completedAt },
  }));
}));
app.post("/lessons/:id/audio", allowRoles(UserRole.STUDENT), asyncRoute(async (req, res) => {
  const input = z.object({
    storageKey: z.string().min(1),
    durationSeconds: z.number().int().positive().optional(),
  }).parse(req.body);
  if (!input.storageKey.startsWith(`uploads/${req.authUser!.id}/`)) {
    return res.status(403).json({ error: "Upload does not belong to this student" });
  }
  const lesson = await prisma.lesson.findFirst({
    where: {
      id: req.params.id,
      status: LessonStatus.PUBLISHED,
      OR: [
        { audience: LessonAudience.ALL_STUDENTS },
        ...(req.authUser?.circleId ? [{ circleId: req.authUser.circleId }] : []),
      ],
    },
    select: { id: true },
  });
  if (!lesson) return res.status(404).json({ error: "Lesson not found" });
  if (!(await objectExists(input.storageKey))) return res.status(400).json({ error: "Uploaded audio object was not found" });
  const submission = await prisma.audioSubmission.create({
    data: {
      lessonId: lesson.id,
      studentId: req.authUser!.id,
      storageKey: input.storageKey,
      durationSeconds: input.durationSeconds,
      expiresAt: addSixMonths(new Date()),
    },
  });
  return res.status(201).json(submission);
}));
app.get("/lessons/:id/submissions", allowRoles(UserRole.SUPER_ADMIN, UserRole.SUPERVISOR), asyncRoute(async (req, res) => {
  const lesson = await prisma.lesson.findFirst({
    where: {
      id: req.params.id,
      ...(req.authUser?.role === UserRole.SUPERVISOR
        ? { circle: { supervisorId: req.authUser.id } }
        : {}),
    },
    select: { id: true },
  });
  if (!lesson) return res.status(404).json({ error: "Lesson not found" });
  const [progress, submissions] = await Promise.all([
    prisma.studentLessonProgress.findMany({
      where: { lessonId: lesson.id },
      include: { student: { select: { id: true, fullName: true, mosqueId: true } } },
      orderBy: { completedAt: "desc" },
    }),
    prisma.audioSubmission.findMany({
      where: { lessonId: lesson.id, status: { not: SubmissionStatus.ARCHIVED } },
      include: { student: { select: { id: true, fullName: true, mosqueId: true } } },
      orderBy: { submittedAt: "desc" },
    }),
  ]);
  return res.json({ progress, submissions });
}));
app.post("/lessons", allowRoles(UserRole.SUPER_ADMIN, UserRole.SUPERVISOR), asyncRoute(async (req, res) => {
  const input = z.object({
    type: z.nativeEnum(LessonType), audience: z.nativeEnum(LessonAudience),
    titleAr: z.string().min(1), titleEn: z.string().min(1),
    descriptionAr: z.string().optional(), descriptionEn: z.string().optional(),
    circleId: z.string().uuid().optional(), weekOf: z.string().date().optional(),
    quranStartPage: z.number().int().min(1).max(604).optional(),
    quranEndPage: z.number().int().min(1).max(604).optional(),
    videoStorageKey: z.string().optional(), status: z.nativeEnum(LessonStatus).default(LessonStatus.DRAFT),
  }).parse(req.body);
  const circleId = req.authUser?.role === UserRole.SUPERVISOR ? req.authUser.circleId : input.circleId;
  if (input.type === LessonType.WEEKLY && (!circleId || !input.weekOf || !input.quranStartPage || !input.quranEndPage || input.quranEndPage < input.quranStartPage)) {
    return res.status(400).json({ error: "Weekly lessons require a circle, week, and valid Quran page range" });
  }
  if (req.authUser?.role === UserRole.SUPERVISOR && input.audience !== LessonAudience.CIRCLE) return res.status(403).json({ error: "Only administrators can publish global lessons" });
  if (input.videoStorageKey && !input.videoStorageKey.startsWith(`uploads/${req.authUser!.id}/`)) {
    return res.status(403).json({ error: "Video upload does not belong to this account" });
  }
  if (input.videoStorageKey && !(await objectExists(input.videoStorageKey))) {
    return res.status(400).json({ error: "Uploaded lesson video was not found" });
  }
  const lesson = await prisma.lesson.create({ data: {
    ...input, circleId, weekOf: input.weekOf ? new Date(`${input.weekOf}T00:00:00.000Z`) : undefined,
    createdById: req.authUser!.id,
    publishedAt: input.status === LessonStatus.PUBLISHED ? new Date() : null,
  } });
  return res.status(201).json(lesson);
}));

app.post("/uploads/presign", allowRoles(UserRole.SUPER_ADMIN, UserRole.SUPERVISOR, UserRole.STUDENT), asyncRoute(async (req, res) => {
  const input = z.object({ contentType: z.string(), contentLength: z.number().int().positive() }).parse(req.body);
  if (req.authUser?.role === UserRole.STUDENT && !input.contentType.startsWith("audio/")) {
    return res.status(403).json({ error: "Students may only upload audio recordings" });
  }
  if (req.authUser?.role === UserRole.STUDENT && input.contentLength > 5 * 1024 * 1024) {
    return res.status(413).json({ error: "Student audio recordings cannot exceed 5 MB" });
  }
  try { return res.json(await createUploadUrl(input.contentType, req.authUser!.id, input.contentLength)); }
  catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : "Invalid upload" }); }
}));
app.post("/submissions", allowRoles(UserRole.STUDENT), asyncRoute(async (req, res) => {
  const input = z.object({ lessonId: z.string().uuid(), storageKey: z.string().min(1), durationSeconds: z.number().int().positive().optional() }).parse(req.body);
  if (!input.storageKey.startsWith(`uploads/${req.authUser!.id}/`)) return res.status(403).json({ error: "Upload does not belong to this student" });
  if (!(await objectExists(input.storageKey))) return res.status(400).json({ error: "Uploaded audio object was not found" });
  const lesson = await prisma.lesson.findFirst({
    where: { id: input.lessonId, status: LessonStatus.PUBLISHED, OR: [{ circleId: req.authUser!.circleId ?? undefined }, { audience: LessonAudience.ALL_STUDENTS }] },
  });
  if (!lesson) return res.status(404).json({ error: "Lesson not found" });
  const submission = await prisma.audioSubmission.create({
    data: { ...input, studentId: req.authUser!.id, expiresAt: addSixMonths(new Date()) },
  });
  return res.status(201).json(submission);
}));
app.get("/media/playback-url", asyncRoute(async (req, res) => {
  const input = z.object({ lessonId: z.string().uuid() }).parse(req.query);
  const lesson = await prisma.lesson.findFirst({
    where: {
      id: input.lessonId,
      status: LessonStatus.PUBLISHED,
      ...(req.authUser?.role === UserRole.SUPER_ADMIN ? {} : {
      OR: [
        { audience: LessonAudience.ALL_STUDENTS },
        ...(req.authUser?.circleId ? [{ circleId: req.authUser.circleId }] : []),
      ],
      }),
    },
    select: { videoStorageKey: true },
  });
  if (!lesson?.videoStorageKey) return res.status(404).json({ error: "Lesson video not found" });
  return res.json({ url: await createDownloadUrl(lesson.videoStorageKey) });
}));
app.get("/media/submission-playback-url", asyncRoute(async (req, res) => {
  const input = z.object({ submissionId: z.string().uuid() }).parse(req.query);
  const submission = await prisma.audioSubmission.findFirst({
    where: {
      id: input.submissionId,
      ...(req.authUser?.role === UserRole.STUDENT ? { studentId: req.authUser.id } : {}),
      ...(req.authUser?.role === UserRole.SUPERVISOR
        ? { lesson: { circle: { supervisorId: req.authUser.id } } }
        : {}),
    },
    select: { storageKey: true },
  });
  if (!submission) return res.status(404).json({ error: "Submission not found" });
  return res.json({ url: await createDownloadUrl(submission.storageKey) });
}));
app.get("/submissions", allowRoles(UserRole.SUPER_ADMIN, UserRole.SUPERVISOR, UserRole.STUDENT), asyncRoute(async (req, res) => {
  const p = pagination(req);
  const where = req.authUser?.role === UserRole.STUDENT
    ? { studentId: req.authUser.id }
    : req.authUser?.role === UserRole.SUPERVISOR
      ? { lesson: { circle: { supervisorId: req.authUser.id } }, status: { not: SubmissionStatus.ARCHIVED } }
      : { status: { not: SubmissionStatus.ARCHIVED } };
  const [items, total] = await Promise.all([
    prisma.audioSubmission.findMany({ where, skip: p.skip, take: p.take, orderBy: { submittedAt: "desc" }, include: { lesson: true, student: { select: { id: true, fullName: true } } } }),
    prisma.audioSubmission.count({ where }),
  ]);
  return res.json({ items, page: p.page, limit: p.limit, total });
}));
app.patch("/submissions/:id/review", allowRoles(UserRole.SUPER_ADMIN, UserRole.SUPERVISOR), asyncRoute(async (req, res) => {
  const input = z.object({ status: z.enum(["REVIEWED", "NEEDS_RETRY"]), feedback: z.string().max(2000).optional() }).parse(req.body);
  const where = req.authUser?.role === UserRole.SUPERVISOR ? { id: req.params.id, lesson: { circle: { supervisorId: req.authUser.id } } } : { id: req.params.id };
  const record = await prisma.audioSubmission.findFirst({ where });
  if (!record) return res.status(404).json({ error: "Submission not found" });
  return res.json(await prisma.audioSubmission.update({ where: { id: record.id }, data: { ...input, reviewedById: req.authUser!.id, reviewedAt: new Date() } }));
}));
app.patch("/submissions/:id/archive", allowRoles(UserRole.SUPER_ADMIN, UserRole.SUPERVISOR), asyncRoute(async (req, res) => {
  const where = req.authUser?.role === UserRole.SUPERVISOR
    ? { id: req.params.id, lesson: { circle: { supervisorId: req.authUser.id } } }
    : { id: req.params.id };
  const record = await prisma.audioSubmission.findFirst({ where });
  if (!record) return res.status(404).json({ error: "Submission not found" });
  return res.json(await prisma.audioSubmission.update({
    where: { id: record.id },
    data: { status: SubmissionStatus.ARCHIVED, archivedAt: new Date() },
  }));
}));

app.get("/attendance", allowRoles(UserRole.SUPER_ADMIN, UserRole.SUPERVISOR), asyncRoute(async (req, res) => {
  const p = pagination(req);
  const date = typeof req.query.date === "string" ? new Date(`${req.query.date}T00:00:00.000Z`) : undefined;
  const where = {
    ...(req.authUser?.role === UserRole.SUPERVISOR ? { circle: { supervisorId: req.authUser.id } } : {}),
    ...(date ? { sessionDate: date } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.attendance.findMany({ where, skip: p.skip, take: p.take, orderBy: { sessionDate: "desc" }, include: { student: { select: { id: true, fullName: true } }, circle: true } }),
    prisma.attendance.count({ where }),
  ]);
  return res.json({ items, page: p.page, limit: p.limit, total });
}));
app.post("/attendance", allowRoles(UserRole.SUPER_ADMIN, UserRole.SUPERVISOR), asyncRoute(async (req, res) => {
  const input = z.object({ circleId: z.string().uuid(), studentId: z.string().uuid(), sessionDate: z.string().date(), status: z.nativeEnum(AttendanceStatus), note: z.string().max(500).optional() }).parse(req.body);
  const membership = await prisma.user.findFirst({
    where: {
      id: input.studentId,
      circleId: input.circleId,
      role: UserRole.STUDENT,
      ...(req.authUser?.role === UserRole.SUPERVISOR ? { circle: { supervisorId: req.authUser.id } } : {}),
    },
  });
  if (!membership) return res.status(403).json({ error: "Student or circle access denied" });
  const result = await prisma.attendance.upsert({
    where: { studentId_sessionDate: { studentId: input.studentId, sessionDate: new Date(`${input.sessionDate}T00:00:00.000Z`) } },
    create: { ...input, sessionDate: new Date(`${input.sessionDate}T00:00:00.000Z`), markedById: req.authUser!.id },
    update: { status: input.status, note: input.note, markedById: req.authUser!.id },
  });
  return res.status(201).json(result);
}));

app.get("/announcements", asyncRoute(async (req, res) => {
  const p = pagination(req);
  const where = req.authUser?.role === UserRole.SUPER_ADMIN
    ? { publishedAt: { not: null, lte: new Date() } }
    : {
        publishedAt: { not: null, lte: new Date() },
        OR: [
          { audience: AnnouncementAudience.ALL_STUDENTS },
          ...(req.authUser?.circleId ? [{ audience: AnnouncementAudience.CIRCLE, circleId: req.authUser.circleId }] : []),
        ],
      };
  const [items, total] = await Promise.all([
    prisma.announcement.findMany({ where, skip: p.skip, take: p.take, orderBy: { publishedAt: "desc" } }),
    prisma.announcement.count({ where }),
  ]);
  return res.json({ items, page: p.page, limit: p.limit, total });
}));
app.post("/announcements", allowRoles(UserRole.SUPER_ADMIN, UserRole.SUPERVISOR), asyncRoute(async (req, res) => {
  const input = z.object({
    audience: z.nativeEnum(AnnouncementAudience), circleId: z.string().uuid().optional(),
    titleAr: z.string().min(1), titleEn: z.string().min(1), bodyAr: z.string().min(1), bodyEn: z.string().min(1),
    publishAt: z.string().datetime().optional(),
  }).parse(req.body);
  const circleId = req.authUser?.role === UserRole.SUPERVISOR ? req.authUser.circleId : input.circleId;
  if (req.authUser?.role === UserRole.SUPERVISOR && input.audience !== AnnouncementAudience.CIRCLE) return res.status(403).json({ error: "Only administrators can publish global announcements" });
  if (input.audience === AnnouncementAudience.CIRCLE && !circleId) return res.status(400).json({ error: "A circle is required for this announcement" });
  const announcement = await prisma.announcement.create({
    data: { ...input, circleId, createdById: req.authUser!.id, publishAt: input.publishAt ? new Date(input.publishAt) : null, publishedAt: input.publishAt ? null : new Date() },
  });
  const notificationSent = announcement.publishedAt ? await notifyAnnouncement(announcement) : false;
  return res.status(201).json({ announcement, notificationSent });
}));
app.get("/wisdom/today", asyncRoute(async (_req, res) => {
  const today = new Date(new Date().toLocaleDateString("en-CA", { timeZone: config.TZ }) + "T00:00:00.000Z");
  const cacheKey = `daily-wisdom:${today.toISOString().slice(0, 10)}`;
  if (process.env.NODE_ENV !== "test" && redis?.status === "ready") {
    try {
      const cached = await redis.get(cacheKey);
      if (cached) return res.json(JSON.parse(cached));
    } catch (error: unknown) {
      console.error("Redis wisdom cache read failed; continuing without cache:", error);
    }
  }
  const wisdom = await prisma.dailyWisdom.findUnique({ where: { date: today } });
  if (wisdom && process.env.NODE_ENV !== "test" && redis?.status === "ready") {
    await redis.set(cacheKey, JSON.stringify(wisdom), "EX", 86_400).catch((error: unknown) => {
      console.error("Redis wisdom cache write failed; continuing without cache:", error);
    });
  }
  return res.json(wisdom);
}));
app.post("/wisdom", allowRoles(UserRole.SUPER_ADMIN), asyncRoute(async (req, res) => {
  const input = z.object({ date: z.string().date(), textAr: z.string().min(1), textEn: z.string().min(1), sourceAr: z.string().optional(), sourceEn: z.string().optional() }).parse(req.body);
  return res.status(201).json(await prisma.dailyWisdom.upsert({
    where: { date: new Date(`${input.date}T00:00:00.000Z`) },
    create: { ...input, date: new Date(`${input.date}T00:00:00.000Z`), createdById: req.authUser!.id },
    update: { ...input },
  }));
}));

async function sendThursdayReminders(): Promise<number> {
  const serviceAccount = config.FCM_SERVICE_ACCOUNT_JSON;
  if (!serviceAccount) {
    console.warn("Thursday reminder skipped: FCM_SERVICE_ACCOUNT_JSON is not configured.");
    return 0;
  }
  const tokens = await prisma.deviceToken.findMany({
    where: { user: { role: UserRole.STUDENT, isActive: true } },
    select: { token: true },
  });
  if (!tokens.length) return 0;
  return sendPush(tokens.map((item) => item.token), {
    title: "تذكير درس الجمعة",
    body: "نذكّركم بدرس الماهر بالقرآن يوم الجمعة.",
    data: { type: "THURSDAY_REMINDER" },
  });
}
async function getFirebaseMessaging() {
  const serviceAccount = config.FCM_SERVICE_ACCOUNT_JSON;
  if (!serviceAccount) throw new Error("FCM_SERVICE_ACCOUNT_JSON is not configured");
  const [app, messaging] = await Promise.all([
    import("firebase-admin/app"),
    import("firebase-admin/messaging"),
  ]);
  if (!app.getApps().length) {
    app.initializeApp({ credential: app.cert(JSON.parse(serviceAccount)) });
  }
  return messaging.getMessaging();
}
async function sendPush(
  tokens: string[],
  notification: { title: string; body: string; data: Record<string, string> },
): Promise<number> {
  const messaging = await getFirebaseMessaging();
  let successCount = 0;
  const invalidTokens: string[] = [];
  for (let offset = 0; offset < tokens.length; offset += 500) {
    const batch = tokens.slice(offset, offset + 500);
    const result = await messaging.sendEachForMulticast({ tokens: batch, notification, data: notification.data });
    successCount += result.successCount;
    result.responses.forEach((response, index) => {
      if (!response.success && ["messaging/invalid-registration-token", "messaging/registration-token-not-registered"].includes(response.error?.code ?? "")) {
        invalidTokens.push(batch[index]);
      }
    });
  }
  if (invalidTokens.length) await prisma.deviceToken.deleteMany({ where: { token: { in: invalidTokens } } });
  return successCount;
}
async function notifyAnnouncement(announcement: {
  id: string;
  circleId: string | null;
  audience: AnnouncementAudience;
  titleAr: string;
  bodyAr: string;
}): Promise<boolean> {
  if (!config.FCM_SERVICE_ACCOUNT_JSON) {
    console.warn(`Announcement ${announcement.id} was published without push: FCM is not configured.`);
    return false;
  }
  const tokens = await prisma.deviceToken.findMany({
    where: {
      user: {
        role: UserRole.STUDENT,
        isActive: true,
        ...(announcement.audience === AnnouncementAudience.CIRCLE && announcement.circleId
          ? { circleId: announcement.circleId }
          : {}),
      },
    },
    select: { token: true },
  });
  await sendPush(tokens.map((item) => item.token), {
    title: announcement.titleAr,
    body: announcement.bodyAr,
    data: { type: "ANNOUNCEMENT", announcementId: announcement.id },
  });
  return true;
}
app.post("/notifications/remind-thursday", allowRoles(UserRole.SUPERVISOR), asyncRoute(async (req, res) => {
  const circle = await prisma.circle.findFirst({ where: { supervisorId: req.authUser!.id } });
  if (!circle) return res.status(403).json({ error: "No assigned circle" });
  const students = await prisma.deviceToken.findMany({
    where: { user: { circleId: circle.id, role: UserRole.STUDENT, isActive: true } },
    select: { token: true },
  });
  if (!config.FCM_SERVICE_ACCOUNT_JSON) return res.status(503).json({ error: "FCM is not configured" });
  const sent = await sendPush(students.map((item) => item.token), {
    title: "تذكير درس الجمعة",
    body: "نذكّركم بدرس الماهر بالقرآن يوم الجمعة.",
    data: { type: "THURSDAY_REMINDER", circleId: circle.id },
  });
  return res.json({ sent });
}));
app.post("/devices", asyncRoute(async (req, res) => {
  const input = z.object({ token: z.string().min(20), platform: z.enum(["ANDROID", "IOS", "WEB"]) }).parse(req.body);
  return res.json(await prisma.deviceToken.upsert({
    where: { token: input.token },
    create: { ...input, userId: req.authUser!.id },
    update: { ...input, userId: req.authUser!.id, lastSeenAt: new Date() },
  }));
}));

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (error instanceof z.ZodError) return res.status(400).json({ error: "Invalid request", details: error.flatten() });
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return res.status(409).json({ error: "A record with the same unique value already exists" });
  }
  console.error("Request failed:", error);
  return res.status(500).json({ error: "Internal server error" });
});

export { app, prisma, sendThursdayReminders, notifyAnnouncement };
