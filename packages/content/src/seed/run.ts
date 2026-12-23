import path from "node:path";
import { config } from "dotenv";
import { createPrismaClient } from "@uyumkontrol/db";
import { applyImport } from "../import";
import { ensurePlatformAdmin } from "../admin";
import { seedBundle } from "./bundle";
import { loadRegulationBundles, removePlaceholderArticles } from "./regulations";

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

    const actor = { userId: admin.id };
    const removed = await removePlaceholderArticles(db, actor);
    if (removed) console.log(`PLACEHOLDER madde kaldırıldı: ${removed}`);

    for (const [label, bundle] of [
      ["Resmî mevzuat", loadRegulationBundles()],
      ["Örnek işlem/kural içeriği", seedBundle],
    ] as const) {
      const result = await applyImport(db, actor, bundle, { dryRun: false });
      if (!result.ok) {
        console.error(result.issues.slice(0, 20));
        throw new Error(`${label} yüklenemedi`);
      }
      console.log(`— ${label}`);
      for (const [entity, s] of Object.entries(result.summary)) {
        if (s.created + s.updated + s.unchanged === 0) continue;
        console.log(`${entity.padEnd(20)} +${s.created} ~${s.updated} =${s.unchanged}`);
      }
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
