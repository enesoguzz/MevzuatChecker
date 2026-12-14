import type { PrismaClient } from "./generated/prisma/client";

export interface DbHealth {
  ok: boolean;
  vectorExtension: boolean;
}

/** Veritabanına erişilebiliyor mu ve pgvector eklentisi kurulu mu? */
export async function checkDbHealth(prisma: PrismaClient): Promise<DbHealth> {
  try {
    const rows = await prisma.$queryRaw<{ installed: boolean }[]>`
      SELECT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'vector') AS installed`;
    return { ok: true, vectorExtension: rows[0]?.installed ?? false };
  } catch {
    return { ok: false, vectorExtension: false };
  }
}
