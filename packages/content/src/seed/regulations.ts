import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { ImportBundle } from "@uyumkontrol/shared";
import { auditContent } from "../audit";
import type { Actor, Db } from "../types";

/** Repo kökündeki resmî mevzuat paketleri (`scripts/mevzuat/extract.py` üretir). */
export const REGULATION_BUNDLE_DIR = path.resolve(
  import.meta.dirname,
  "../../../../content/mevzuat",
);

/** Klasördeki tüm `*.json` paketlerini tek bir içe aktarma paketinde birleştirir (dosya adı sırasıyla). */
export function loadRegulationBundles(dir = REGULATION_BUNDLE_DIR): {
  regulations: unknown[];
  articles: unknown[];
} {
  const files = readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort();
  const out = { regulations: [] as unknown[], articles: [] as unknown[] };
  for (const f of files) {
    const b = JSON.parse(readFileSync(path.join(dir, f), "utf8")) as Partial<ImportBundle>;
    out.regulations.push(...(b.regulations ?? []));
    out.articles.push(...(b.articles ?? []));
  }
  return out;
}

/**
 * Faz 1 seed'inden kalan PLACEHOLDER maddeleri (hiç yayımlanmamış olanlar) ve kontrol eşlemelerini
 * kaldırır. Gerçek mevzuat geldikten sonra eşlemeyi alan uzmanı yapar (otomatik eşleme yok).
 */
export async function removePlaceholderArticles(db: Db, actor: Actor): Promise<number> {
  return db.$transaction(async (tx) => {
    const rows = await tx.regulationArticle.findMany({
      where: { number: { startsWith: "PLACEHOLDER" }, publishedAt: null },
      include: { controls: true },
    });
    for (const a of rows) {
      for (const m of a.controls) {
        await tx.controlArticleMap.delete({
          where: { controlId_articleId: { controlId: m.controlId, articleId: a.id } },
        });
        await auditContent(tx, actor, "content.delete", "controlArticleMap", m.controlId, m, null);
      }
      await tx.regulationArticle.delete({ where: { id: a.id } });
      await auditContent(tx, actor, "content.delete", "article", a.id, a, null);
    }
    return rows.length;
  });
}
