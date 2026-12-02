import "dotenv/config";
import argon2 from "argon2";
import { PrismaClient, UserRole } from "@prisma/client";

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const [adminPassword, supervisorPassword, studentPassword] = await Promise.all([
    argon2.hash(process.env.SEED_ADMIN_PASSWORD ?? "Admin123!"),
    argon2.hash(process.env.SEED_SUPERVISOR_PASSWORD ?? "Supervisor123!"),
    argon2.hash(process.env.SEED_STUDENT_PASSWORD ?? "Student123!"),
  ]);
  const level = await prisma.level.upsert({
    where: { id: "00000000-0000-4000-8000-000000000001" },
    update: {},
    create: {
      id: "00000000-0000-4000-8000-000000000001",
      nameAr: "المستوى الأول",
      nameEn: "Level One",
    },
  });
  const admin = await prisma.user.upsert({
    where: { username: "admin" },
    update: {},
    create: {
      username: "admin",
      fullName: "مدير النظام",
      passwordHash: adminPassword,
      role: UserRole.SUPER_ADMIN,
    },
  });
  const supervisor = await prisma.user.upsert({
    where: { username: "supervisor" },
    update: {},
    create: {
      username: "supervisor",
      fullName: "مشرف تجريبي",
      passwordHash: supervisorPassword,
      role: UserRole.SUPERVISOR,
    },
  });
  const circle = await prisma.circle.upsert({
    where: { slug: "demo-circle" },
    update: { supervisorId: supervisor.id },
    create: {
      slug: "demo-circle",
      nameAr: "حلقة النور",
      nameEn: "Al-Noor Circle",
      levelId: level.id,
      supervisorId: supervisor.id,
    },
  });
  await prisma.user.update({
    where: { id: supervisor.id },
    data: { circleId: circle.id },
  });
  await prisma.user.upsert({
    where: { username: "student" },
    update: { mosqueId: "1001", fullName: "طالب تجريبي", circleId: circle.id },
    create: {
      username: "student",
      fullName: "طالب تجريبي",
      mosqueId: "1001",
      passwordHash: studentPassword,
      role: UserRole.STUDENT,
      circleId: circle.id,
    },
  });
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  await prisma.dailyWisdom.upsert({
    where: { date: today },
    update: {},
    create: {
      date: today,
      createdById: admin.id,
      textAr: "خيركم من تعلم القرآن وعلمه.",
      textEn: "The best of you are those who learn the Quran and teach it.",
      sourceAr: "حديث شريف",
    },
  });
  console.log("Seed complete: admin, supervisor, circle, student, daily wisdom.");
}

main()
  .catch((error: unknown) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
