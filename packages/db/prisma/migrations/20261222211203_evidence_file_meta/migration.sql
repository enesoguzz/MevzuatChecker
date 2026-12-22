-- AlterTable
ALTER TABLE "evidence" ADD COLUMN     "contentType" TEXT,
ADD COLUMN     "fileSize" INTEGER,
ADD COLUMN     "sha256" TEXT;
