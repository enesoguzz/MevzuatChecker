-- CreateEnum
CREATE TYPE "ConfigScanStatus" AS ENUM ('pending', 'completed');

-- CreateTable
CREATE TABLE "config_scan" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "vendor" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "hostname" TEXT,
    "osVersion" TEXT,
    "reference" TEXT,
    "maskedConfig" TEXT NOT NULL,
    "maskedSha256" TEXT NOT NULL,
    "status" "ConfigScanStatus" NOT NULL DEFAULT 'pending',
    "answers" JSONB NOT NULL DEFAULT '{}',
    "result" JSONB,
    "overallStatus" "OverallStatus",
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "config_scan_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "config_scan_orgId_createdAt_idx" ON "config_scan"("orgId", "createdAt");

-- AddForeignKey
ALTER TABLE "config_scan" ADD CONSTRAINT "config_scan_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "config_scan" ADD CONSTRAINT "config_scan_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
