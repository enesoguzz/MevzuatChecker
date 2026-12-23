-- AlterTable
ALTER TABLE "compliance_check" ADD COLUMN     "reference" TEXT;

-- CreateIndex
CREATE INDEX "compliance_check_orgId_status_idx" ON "compliance_check"("orgId", "status");
