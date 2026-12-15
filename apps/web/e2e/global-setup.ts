import path from "node:path";
import { ensurePlatformAdmin } from "@uyumkontrol/content";
import { createPrismaClient } from "@uyumkontrol/db";
import { config } from "dotenv";

config({ path: path.resolve(import.meta.dirname, "../../../.env"), quiet: true });

export const E2E_ADMIN = {
  email: process.env.E2E_ADMIN_EMAIL ?? "e2e-admin@uyumkontrol.local",
  password: process.env.E2E_ADMIN_PASSWORD ?? "e2e-admin-password-123",
};

/** E2E için platform admin hesabını hazırlar (idempotent). */
export default async function globalSetup() {
  const db = createPrismaClient(process.env.DATABASE_URL);
  try {
    await ensurePlatformAdmin(db, { ...E2E_ADMIN, name: "E2E Admin" });
  } finally {
    await db.$disconnect();
  }
}
