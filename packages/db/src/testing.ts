import type { PrismaClient } from "./generated/prisma/client";

/**
 * YALNIZCA TESTLER İÇİN: tüm tabloları boşaltır. audit_log append-only trigger'ları
 * `session_replication_role = replica` ile bu oturumda devre dışı bırakılır.
 */
export async function resetDatabase(prisma: PrismaClient): Promise<void> {
  const url = process.env.DATABASE_URL_TEST ?? "";
  if (!/_test\b/.test(url) && process.env.CI !== "true") {
    throw new Error("resetDatabase yalnızca test veritabanında çalışır (DATABASE_URL_TEST)");
  }
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  const list = tables.map((t) => `"public"."${t.tablename}"`).join(", ");
  await prisma.$transaction([
    prisma.$executeRawUnsafe("SET LOCAL session_replication_role = replica"),
    prisma.$executeRawUnsafe(`TRUNCATE ${list} RESTART IDENTITY CASCADE`),
  ]);
}

export function testDatabaseUrl(): string | undefined {
  return process.env.DATABASE_URL_TEST;
}
