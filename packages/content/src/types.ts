import type { Prisma, PrismaClient } from "@uyumkontrol/db";

/** İşlemi yapan platform kullanıcısı (değişiklik geçmişi için). */
export interface Actor {
  userId: string;
}

export type Db = PrismaClient;
export type Tx = Prisma.TransactionClient;

/** İnceleme akışına tabi içerik varlıkları. */
export const CONTENT_ENTITIES = [
  "regulation",
  "article",
  "control",
  "deviceType",
  "operation",
  "rule",
] as const;
export type ContentEntity = (typeof CONTENT_ENTITIES)[number];
