import { randomUUID } from "node:crypto";
import { S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { config } from "./config";

export const s3 = new S3Client({
  region: config.S3_REGION,
  endpoint: config.S3_ENDPOINT,
  forcePathStyle: config.S3_FORCE_PATH_STYLE,
  credentials: { accessKeyId: config.S3_ACCESS_KEY, secretAccessKey: config.S3_SECRET_KEY },
});

const publicS3 = config.S3_PUBLIC_ENDPOINT
  ? new S3Client({
      region: config.S3_REGION,
      endpoint: config.S3_PUBLIC_ENDPOINT,
      forcePathStyle: config.S3_FORCE_PATH_STYLE,
      credentials: { accessKeyId: config.S3_ACCESS_KEY, secretAccessKey: config.S3_SECRET_KEY },
    })
  : s3;

const acceptedTypes = new Set(["audio/mp4", "audio/aac", "audio/ogg", "audio/webm", "video/mp4"]);

export async function createUploadUrl(
  contentType: string,
  userId: string,
  contentLength: number,
): Promise<{ key: string; url: string }> {
  if (!acceptedTypes.has(contentType)) throw new Error("Unsupported media content type");
  const maximumLength = contentType.startsWith("video/") ? 500 * 1024 * 1024 : 50 * 1024 * 1024;
  if (!Number.isSafeInteger(contentLength) || contentLength < 1 || contentLength > maximumLength) {
    throw new Error(`Media length must be between 1 byte and ${maximumLength} bytes`);
  }
  const extension = contentType.split("/")[1].replace("mp4", "m4a");
  const key = `uploads/${userId}/${new Date().toISOString().slice(0, 10)}/${randomUUID()}.${extension}`;
  const command = new PutObjectCommand({
    Bucket: config.S3_BUCKET,
    Key: key,
    ContentType: contentType,
    ContentLength: contentLength,
  });
  return { key, url: await getSignedUrl(publicS3, command, { expiresIn: 300 }) };
}

export async function objectExists(key: string): Promise<boolean> {
  try {
    await s3.send(new HeadObjectCommand({ Bucket: config.S3_BUCKET, Key: key }));
    return true;
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "$metadata" in error &&
      typeof error.$metadata === "object" &&
      error.$metadata !== null &&
      "httpStatusCode" in error.$metadata &&
      error.$metadata.httpStatusCode === 404
    ) {
      return false;
    }
    throw error;
  }
}

export async function createDownloadUrl(key: string): Promise<string> {
  return getSignedUrl(
    publicS3,
    new GetObjectCommand({ Bucket: config.S3_BUCKET, Key: key }),
    { expiresIn: 300 },
  );
}
