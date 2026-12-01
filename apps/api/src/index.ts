import cron from "node-cron";
import { config } from "./config";
import { app, notifyAnnouncement, prisma, redis, sendThursdayReminders } from "./server";

const thursdayJob = cron.schedule("0 10 * * 4", () => {
  void sendThursdayReminders().catch((error: unknown) => console.error("Scheduled reminder failed:", error));
}, { timezone: config.TZ });

const retentionJob = cron.schedule("30 2 * * *", async () => {
  try {
    const archived = await prisma.audioSubmission.updateMany({
      where: { expiresAt: { lte: new Date() }, archivedAt: null },
      data: { status: "ARCHIVED", archivedAt: new Date() },
    });
    if (archived.count) console.log(`Archived ${archived.count} expired audio submissions.`);
  } catch (error) {
    console.error("Audio retention job failed:", error);
  }
}, { timezone: config.TZ });

const announcementJob = cron.schedule("* * * * *", async () => {
  try {
    const due = await prisma.announcement.findMany({
      where: { publishedAt: null, publishAt: { lte: new Date() } },
    });
    for (const announcement of due) {
      const updated = await prisma.announcement.updateMany({
        where: { id: announcement.id, publishedAt: null, publishAt: { lte: new Date() } },
        data: { publishedAt: new Date() },
      });
      if (updated.count === 1) {
        await notifyAnnouncement(announcement);
      }
    }
  } catch (error) {
    console.error("Scheduled announcement publishing failed:", error);
  }
}, { timezone: config.TZ });

let server: ReturnType<typeof app.listen> | undefined;

async function start(): Promise<void> {
  await redis.connect();
  server = app.listen(config.PORT, () => console.log(`API listening on http://localhost:${config.PORT}; Swagger: /docs`));
}

function shutdown(): void {
  thursdayJob.stop();
  retentionJob.stop();
  announcementJob.stop();
  if (server) server.close(() => { void Promise.all([prisma.$disconnect(), redis.quit()]); });
  else void Promise.all([prisma.$disconnect(), redis.quit()]);
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
void start().catch((error: unknown) => {
  console.error("API startup failed:", error);
  process.exitCode = 1;
});
