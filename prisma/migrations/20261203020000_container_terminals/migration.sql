DROP INDEX "User_systemUid_key";

ALTER TABLE "User" DROP COLUMN "systemUid";

ALTER TABLE "Session" DROP COLUMN "ttydPort", ADD COLUMN "workspace" TEXT;
