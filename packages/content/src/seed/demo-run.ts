import path from "node:path";
import { config } from "dotenv";
import { CISCO_SAMPLE, FORTIOS_SAMPLE } from "@uyumkontrol/config-parser/samples";
import { createPrismaClient, tenantDb } from "@uyumkontrol/db";
import { ensureCredentialUser, ensurePlatformAdmin } from "../admin";
import { addEvidence, saveCheck, setCheckStatus } from "../checks";
import { completeScan, createScan } from "../scans";
import { applyImport } from "../import";
import type { ContentEntity, Db } from "../types";
import { bulkTransitionArticles, transitionStatus } from "../workflow";
import { DEMO_ORG, DEMO_REGULATIONS, demoBundle } from "./demo";
import { loadRegulationBundles } from "./regulations";

/**
 * Demo/önizleme veritabanını hazırlar: resmî mevzuat + ÖRNEK işlem/kural içeriği (yayımlanmış),
 * örnek kurum, mühendis kullanıcı ve birkaç örnek kontrol kaydı.
 *
 * YALNIZCA adı `_demo` ile biten veritabanında çalışır (`DATABASE_URL_DEMO`). Örnek içerik alan
 * uzmanınca onaylanmamıştır; gerçek veritabanına yüklenmez.
 */

config({ path: path.resolve(import.meta.dirname, "../../../../.env"), quiet: true });

async function main() {
  const url = process.env.DATABASE_URL_DEMO;
  if (!url) throw new Error("DATABASE_URL_DEMO tanımlı olmalı (.env)");
  const adminEmail = process.env.SEED_ADMIN_EMAIL;
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  const userEmail = process.env.DEMO_USER_EMAIL ?? "muhendis@ornek-banka.demo";
  const userPassword = process.env.DEMO_USER_PASSWORD;
  if (!adminEmail || !adminPassword || !userPassword) {
    throw new Error("SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD ve DEMO_USER_PASSWORD tanımlı olmalı");
  }

  const db = createPrismaClient(url);
  try {
    const [row] = await db.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
    if (!row?.name.endsWith("_demo")) {
      throw new Error(
        `Demo içeriği yalnızca adı _demo ile biten veritabanına yüklenir (${row?.name})`,
      );
    }
    if (await db.organization.findUnique({ where: { slug: DEMO_ORG.slug } })) {
      console.log(
        "Demo veritabanı zaten hazır. Yeniden kurmak için veritabanını silip tekrar oluşturun.",
      );
      return;
    }

    const admin = await ensurePlatformAdmin(db, { email: adminEmail, password: adminPassword });
    const engineer = await ensureCredentialUser(db, {
      email: userEmail,
      password: userPassword,
      name: "Ayşe Yılmaz (demo mühendis)",
    });
    const actor = { userId: admin.id };

    for (const [label, bundle] of [
      ["Resmî mevzuat", loadRegulationBundles()],
      ["Örnek (demo) içerik", demoBundle],
    ] as const) {
      const r = await applyImport(db, actor, bundle, { dryRun: false });
      if (!r.ok) {
        console.error(r.issues.slice(0, 20));
        throw new Error(`${label} yüklenemedi`);
      }
      console.log(`— ${label} yüklendi`);
    }

    // Yayın sırası bağımlılıkları izler: mevzuat → madde → kontrol → cihaz tipi → işlem → kural.
    const regs = await db.regulation.findMany({ where: { code: { in: [...DEMO_REGULATIONS] } } });
    for (const reg of regs) {
      await publishOne(db, actor, "regulation", reg.id);
      await bulkTransitionArticles(db, actor, reg.id, "reviewed");
      const res = await bulkTransitionArticles(db, actor, reg.id, "published");
      console.log(`${reg.code}: ${res.updated} madde yayımlandı`);
    }
    for (const [entity, ids] of [
      ["control", (await db.control.findMany()).map((x) => x.id)],
      ["deviceType", (await db.deviceType.findMany()).map((x) => x.id)],
      ["operation", (await db.operation.findMany()).map((x) => x.id)],
      ["rule", (await db.rule.findMany()).map((x) => x.id)],
    ] as const) {
      for (const id of ids) await publishOne(db, actor, entity, id);
      console.log(`${entity}: ${ids.length} yayımlandı`);
    }

    const org = await db.organization.create({
      data: {
        name: DEMO_ORG.name,
        slug: DEMO_ORG.slug,
        profile: { create: DEMO_ORG.profile },
        memberships: {
          create: [
            { userId: engineer.id, role: "engineer" },
            { userId: admin.id, role: "owner" },
          ],
        },
      },
    });

    // Örnek kontrol kayıtları (geçmiş ve detay ekranlarını göstermek için).
    const t = tenantDb(db, org.id);
    const op = (code: string) => db.operation.findUniqueOrThrow({ where: { code } });
    const samples = [
      {
        op: "SW_PORT_ENABLE",
        reference: "CHG-2026-0412",
        params: { port_mode: "access", vlan_purpose: "user", nac_8021x: true, port_security: true },
        applied: true,
        evidence: [
          {
            type: "text" as const,
            text: "Gi1/0/14 portu 802.1X ile açıldı; show run çıktısı eklendi.",
          },
        ],
      },
      {
        op: "SW_PORT_ENABLE",
        reference: "CHG-2026-0418",
        params: {
          port_mode: "access",
          vlan_purpose: "guest",
          nac_8021x: false,
          port_security: false,
        },
        applied: false,
        evidence: [],
      },
      {
        op: "FW_POLICY_ADD",
        reference: "CHG-2026-0420",
        params: {
          source_zone: "wan",
          destination_zone: "dmz",
          service_any: false,
          logging: "all",
        },
        applied: true,
        evidence: [
          {
            type: "link" as const,
            url: "https://example.com/ticket/CHG-2026-0420",
            text: "Değişiklik kaydı",
          },
        ],
      },
    ];
    for (const s of samples) {
      const saved = await saveCheck(
        db,
        t,
        { userId: engineer.id },
        {
          operationId: (await op(s.op)).id,
          params: s.params,
          reference: s.reference,
        },
      );
      if (!saved.ok) throw new Error(`Örnek kontrol kaydedilemedi: ${s.op} ${saved.error}`);
      for (const e of s.evidence) await addEvidence(t, { userId: engineer.id }, saved.id, e);
      if (s.applied) await setCheckStatus(t, { userId: engineer.id }, saved.id, "applied");
    }

    // Örnek config taramaları (uydurma cihazlar).
    for (const [fileName, text, reference, answers] of [
      [
        "sw-kat1-running-config.txt",
        CISCO_SAMPLE,
        "CHG-2026-0431",
        { "vlan:10": "user", "vlan:99": "management" },
      ],
      [
        "fw-merkez.conf",
        FORTIOS_SAMPLE,
        "CHG-2026-0432",
        { "if:wan1": "wan", "if:internal": "internal", "if:dmz": "dmz" },
      ],
    ] as const) {
      const scan = await createScan(
        t,
        { userId: engineer.id },
        { fileName, reference, data: new TextEncoder().encode(text) },
      );
      await completeScan(db, t, { userId: engineer.id }, scan.id, answers);
    }
    console.log(`Demo kurumu: ${org.name} · kullanıcı: ${userEmail}`);
  } finally {
    await db.$disconnect();
  }
}

async function publishOne(db: Db, actor: { userId: string }, entity: ContentEntity, id: string) {
  await transitionStatus(db, actor, entity, id, "reviewed");
  await transitionStatus(db, actor, entity, id, "published");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
