import { ensurePlatformAdmin } from "@uyumkontrol/content";
import { createPrismaClient } from "@uyumkontrol/db";
import { e2eDatabaseUrl } from "./env";

export const E2E_ADMIN = {
  email: process.env.E2E_ADMIN_EMAIL ?? "e2e-admin@uyumkontrol.local",
  password: process.env.E2E_ADMIN_PASSWORD ?? "e2e-admin-password-123",
};

/** E2E için platform admin hesabını hazırlar (idempotent). */
export default async function globalSetup() {
  const db = createPrismaClient(e2eDatabaseUrl);
  try {
    await ensurePlatformAdmin(db, { ...E2E_ADMIN, name: "E2E Admin" });
  } finally {
    await db.$disconnect();
  }
}
