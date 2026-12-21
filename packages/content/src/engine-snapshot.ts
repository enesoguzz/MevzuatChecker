import {
  evaluate,
  type ArticleRef,
  type EngineOutput,
  type OrgProfileInput,
  type RawParams,
  type RuleSnapshot,
} from "@uyumkontrol/rules-engine";
import { conditionSchema, type ParameterDefinition } from "@uyumkontrol/shared";
import type { Prisma } from "@uyumkontrol/db";
import { ContentError } from "./errors";
import { parseOptions } from "./parameters";
import type { Db } from "./types";

/**
 * Kural motorunun girdisini (işlem + kural görüntüleri) veritabanından üretir.
 *
 * - Varsayılan: YALNIZCA yayımlanmış içerik (son kullanıcı akışı). Zincirdeki her halka
 *   yayımlanmış olmalı: işlem + cihaz tipi, kural + kontrol, madde + mevzuat.
 * - `includeDrafts`: yalnızca admin "Kural deneme" ekranı için. Arşivlenmemiş tüm içerik
 *   kullanılır; her kural anahtarının en yeni (açık ya da yayımlanmış) sürümü alınır.
 */
export interface SnapshotOptions {
  includeDrafts?: boolean;
}

export interface EngineSnapshot {
  operation: {
    id: string;
    code: string;
    name: string;
    status: string;
    parameters: ParameterDefinition[];
  };
  rules: (RuleSnapshot & { status: string })[];
  contentUpdatedAt: string | null;
}

const PUBLISHED = "published" as const;
const NOT_ARCHIVED = { not: "archived" } as const;

export async function loadEngineSnapshot(
  db: Db,
  operationId: string,
  options: SnapshotOptions = {},
): Promise<EngineSnapshot | null> {
  const drafts = options.includeDrafts === true;
  const visible = drafts ? NOT_ARCHIVED : PUBLISHED;

  const op = await db.operation.findFirst({
    where: { id: operationId, status: visible, deviceType: { status: visible } },
    include: { parameters: { orderBy: [{ order: "asc" }, { key: "asc" }] } },
  });
  if (!op) return null;

  const articleWhere: Prisma.ControlArticleMapWhereInput = {
    article: { status: visible, regulation: { status: visible } },
  };
  const rows = await db.rule.findMany({
    where: {
      operationId,
      status: drafts ? NOT_ARCHIVED : PUBLISHED,
      control: { status: visible },
    },
    orderBy: [{ ruleKey: "asc" }, { version: "desc" }],
    include: {
      control: {
        include: {
          articles: {
            where: articleWhere,
            include: { article: { include: { regulation: true } } },
          },
        },
      },
    },
  });

  // Taslak modunda bir anahtarın hem yayımlanmış hem açık sürümü olabilir: en yenisi kazanır.
  const latest = new Map<string, (typeof rows)[number]>();
  for (const r of rows) if (!latest.has(r.ruleKey)) latest.set(r.ruleKey, r);

  const stamps: (Date | null)[] = [stamp(op, drafts)];
  const rules = [...latest.values()].map((r) => {
    const parsed = conditionSchema.safeParse(r.conditions);
    if (!parsed.success) {
      throw new ContentError(
        "invalid_conditions",
        `Kural koşulu okunamadı: ${r.ruleKey} v${r.version}`,
      );
    }
    stamps.push(stamp(r, drafts), stamp(r.control, drafts));
    const articles: ArticleRef[] = r.control.articles.map(({ article }) => {
      stamps.push(stamp(article, drafts), stamp(article.regulation, drafts));
      return {
        id: article.id,
        regulationCode: article.regulation.code,
        regulationName: article.regulation.name,
        number: article.number,
        sortOrder: article.sortOrder,
        title: article.title,
        sourceUrl: article.sourceUrl ?? article.regulation.sourceUrl,
      };
    });
    return {
      id: r.id,
      ruleKey: r.ruleKey,
      version: r.version,
      status: r.status,
      operationId: r.operationId,
      conditions: parsed.data,
      outcome: r.outcome,
      priority: r.priority,
      mustDo: [...r.mustDo],
      mustNotDo: [...r.mustNotDo],
      evidenceRequired: [...r.evidenceRequired],
      control: {
        id: r.control.id,
        code: r.control.code,
        title: r.control.title,
        category: r.control.category,
      },
      articles,
    };
  });

  const times = stamps.filter((d): d is Date => d !== null).map((d) => d.getTime());
  return {
    operation: {
      id: op.id,
      code: op.code,
      name: op.name,
      status: op.status,
      parameters: op.parameters.map((p) => ({
        key: p.key,
        label: p.label,
        type: p.type,
        options: parseOptions(p.options),
        required: p.required,
        order: p.order,
        helpText: p.helpText,
      })),
    },
    rules,
    contentUpdatedAt: times.length > 0 ? new Date(Math.max(...times)).toISOString() : null,
  };
}

/** Yayın modunda içeriğin yayımlanma zamanı, taslak modunda son düzenleme zamanı. */
function stamp(row: { publishedAt: Date | null; updatedAt: Date }, drafts: boolean): Date | null {
  return drafts ? row.updatedAt : row.publishedAt;
}

export interface EvaluateOperationInput {
  operationId: string;
  orgProfile: OrgProfileInput;
  params: RawParams;
  includeDrafts?: boolean;
}

/** Girdi yükle + motoru çalıştır. İşlem bulunamazsa (ya da yayımlanmamışsa) `null`. */
export async function evaluateOperation(
  db: Db,
  input: EvaluateOperationInput,
): Promise<{ snapshot: EngineSnapshot; output: EngineOutput } | null> {
  const snapshot = await loadEngineSnapshot(db, input.operationId, {
    includeDrafts: input.includeDrafts,
  });
  if (!snapshot) return null;
  const output = evaluate({
    orgProfile: input.orgProfile,
    operation: snapshot.operation,
    params: input.params,
    rules: snapshot.rules,
    contentUpdatedAt: snapshot.contentUpdatedAt,
  });
  return { snapshot, output };
}
