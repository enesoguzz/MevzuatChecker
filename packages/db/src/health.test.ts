import path from "node:path";
import { config } from "dotenv";
import { afterAll, describe, expect, it } from "vitest";
import { createPrismaClient } from "./client";
import { checkDbHealth } from "./health";

config({ path: path.resolve(import.meta.dirname, "../../../.env"), quiet: true });

const url = process.env.DATABASE_URL_TEST ?? process.env.DATABASE_URL;

// DB gerektiren testler yalnızca bir veritabanı URL'i varsa çalışır (CI'da her zaman vardır).
describe.skipIf(!url)("checkDbHealth (integration)", () => {
  const prisma = url ? createPrismaClient(url) : undefined;

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  it("connects and sees the pgvector extension", async () => {
    await expect(checkDbHealth(prisma!)).resolves.toEqual({ ok: true, vectorExtension: true });
  });
});

describe("checkDbHealth (unreachable)", () => {
  it("reports not ok instead of throwing", async () => {
    const bad = createPrismaClient("postgresql://x:x@127.0.0.1:1/none?connect_timeout=1");
    await expect(checkDbHealth(bad)).resolves.toEqual({ ok: false, vectorExtension: false });
    await bad.$disconnect();
  });
});
