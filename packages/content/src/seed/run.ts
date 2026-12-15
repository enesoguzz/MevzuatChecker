import path from "node:path";
import { config } from "dotenv";
import { createPrismaClient } from "@uyumkontrol/db";
import { applyImport } from "../import";
import { ensurePlatformAdmin } from "../admin";
import { seedBundle } from "./bundle";

config({ path: path.resolve(import.meta.dirname, "../../../../.env"), quiet: true });

async function main() {
  const email = process.env.SEED_ADMIN_EMAIL;
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!email || !password) {
    throw new Error("SEED_ADMIN_EMAIL ve SEED_ADMIN_PASSWORD tanımlı olmalı (.env)");
  }
  const db = createPrismaClient(process.env.DATABASE_URL);
  try {
    const admin = await ensurePlatformAdmin(db, { email, password });
    console.log(`Platform admin ${admin.created ? "oluşturuldu" : "güncellendi"}: ${email}`);

    const result = await applyImport(db, { userId: admin.id }, seedBundle, { dryRun: false });
    if (!result.ok) {
      console.error(result.issues);
      throw new Error("Seed içeriği yüklenemedi");
    }
    for (const [entity, s] of Object.entries(result.summary)) {
      console.log(`${entity.padEnd(20)} +${s.created} ~${s.updated} =${s.unchanged}`);
    }
    console.log("Tüm seed içeriği draft durumunda. Yayımlamadan önce alan uzmanı doğrulamalı.");
  } finally {
    await db.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
