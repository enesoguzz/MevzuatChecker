import path from "node:path";
import { config } from "dotenv";
import { createPrismaClient } from "@uyumkontrol/db";
import { resetDatabase } from "@uyumkontrol/db/testing";
import type { Actor, Db } from "./types";

config({ path: path.resolve(import.meta.dirname, "../../../.env"), quiet: true });

export const testUrl = process.env.DATABASE_URL_TEST;
export const actor: Actor = { userId: "admin-1" };

export function testDb(): Db {
  return createPrismaClient(testUrl);
}

export async function resetWithAdmin(db: Db) {
  await resetDatabase(db);
  await db.user.create({
    data: { id: actor.userId, name: "Admin", email: "admin@example.test", platformRole: "admin" },
  });
}

/** Yayın akışını iki adımda tamamlar (draft → reviewed → published). */
export async function publish(fn: (to: "reviewed" | "published") => Promise<void>): Promise<void> {
  await fn("reviewed");
  await fn("published");
}
