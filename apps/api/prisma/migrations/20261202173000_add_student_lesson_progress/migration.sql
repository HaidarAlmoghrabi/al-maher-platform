CREATE TABLE "StudentLessonProgress" (
    "id" UUID NOT NULL,
    "lessonId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "isCompleted" BOOLEAN NOT NULL DEFAULT false,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudentLessonProgress_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "StudentLessonProgress_lessonId_studentId_key"
ON "StudentLessonProgress"("lessonId", "studentId");

CREATE INDEX "StudentLessonProgress_studentId_completedAt_idx"
ON "StudentLessonProgress"("studentId", "completedAt");

ALTER TABLE "StudentLessonProgress"
ADD CONSTRAINT "StudentLessonProgress_lessonId_fkey"
FOREIGN KEY ("lessonId") REFERENCES "Lesson"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "StudentLessonProgress"
ADD CONSTRAINT "StudentLessonProgress_studentId_fkey"
FOREIGN KEY ("studentId") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
