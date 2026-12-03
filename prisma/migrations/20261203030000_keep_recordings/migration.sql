-- Deleting a session no longer deletes its recordings
ALTER TABLE "Recording" DROP CONSTRAINT "Recording_sessionId_fkey";
ALTER TABLE "Recording" ALTER COLUMN "sessionId" DROP NOT NULL;
ALTER TABLE "Recording" ADD CONSTRAINT "Recording_sessionId_fkey"
  FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE SET NULL ON UPDATE CASCADE;
