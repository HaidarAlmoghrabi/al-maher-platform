import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.preprocess(
    (value) => value === "" ? undefined : value,
    z.string().url().optional(),
  ),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  JWT_REFRESH_TTL: z.string().default("7d"),
  RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(60).default(2000),
  JWT_ACCESS_TTL: z.string().default("15m"),
  PORT: z.coerce.number().int().positive().default(
    Number(process.env.PORT ?? 4000),
  ),
  WEB_ORIGIN: z.string().min(1).default("http://localhost:3000"),
  S3_ENDPOINT: z.string().url().default("http://localhost:9000"),
  S3_PUBLIC_ENDPOINT: z.preprocess(
    (value) => value === "" ? undefined : value,
    z.string().url().optional(),
  ),
  S3_REGION: z.string().default("us-east-1"),
  S3_BUCKET: z.string().default("al-maher-media"),
  S3_ACCESS_KEY: z.string().default("minioadmin"),
  S3_SECRET_KEY: z.string().default("minioadmin"),
  S3_FORCE_PATH_STYLE: z.coerce.boolean().default(true),
  FCM_SERVICE_ACCOUNT_JSON: z.string().optional(),
  APP_LATEST_VERSION: z.string().regex(/^\d+\.\d+\.\d+$/).default("1.0.0"),
  APP_DOWNLOAD_URL: z.preprocess(
    (value) => value === "" ? undefined : value,
    z.string().url().optional(),
  ),
  APP_FORCE_UPDATE: z.string().default("false").transform((value) => value.toLowerCase() === "true"),
  TZ: z.string().default("Asia/Damascus"),
});

export const config = schema.parse(process.env);
