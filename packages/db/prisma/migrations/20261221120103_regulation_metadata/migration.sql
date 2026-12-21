-- CreateEnum
CREATE TYPE "RegulationKind" AS ENUM ('law', 'presidential_decree', 'bylaw', 'communique', 'circular', 'guide', 'standard', 'other');

-- AlterTable
ALTER TABLE "regulation" ADD COLUMN     "gazetteDate" DATE,
ADD COLUMN     "kind" "RegulationKind" NOT NULL DEFAULT 'other',
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "sourceSha256" TEXT;

-- AlterTable
ALTER TABLE "regulation_article" ADD COLUMN     "level" INTEGER,
ADD COLUMN     "repealed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "sortOrder" INTEGER NOT NULL DEFAULT 0;
