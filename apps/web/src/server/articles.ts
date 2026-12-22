import "server-only";
import { getPrisma } from "@uyumkontrol/db";
import type { ArticleDetail } from "@/components/check/result-view";

/** Sonuçtaki maddelerin güncel YAYIMLANMIŞ metni ve BİG seviyesi. */
export async function loadArticleDetails(ids: string[]): Promise<Map<string, ArticleDetail>> {
  if (ids.length === 0) return new Map();
  const rows = await getPrisma().regulationArticle.findMany({
    where: { id: { in: ids }, status: "published", regulation: { status: "published" } },
    select: { id: true, body: true, level: true },
  });
  return new Map(rows.map((r) => [r.id, { body: r.body, level: r.level }]));
}
