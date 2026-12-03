CREATE TABLE "Task" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tool" "Tool" NOT NULL,
    "prompt" TEXT NOT NULL,
    "directory" TEXT NOT NULL DEFAULT '',
    "mode" TEXT NOT NULL DEFAULT 'edits',
    "status" TEXT NOT NULL DEFAULT 'queued',
    "result" TEXT,
    "diff" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "Task_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Task_userId_createdAt_idx" ON "Task"("userId", "createdAt");

CREATE INDEX "Task_status_idx" ON "Task"("status");

ALTER TABLE "Task" ADD CONSTRAINT "Task_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
