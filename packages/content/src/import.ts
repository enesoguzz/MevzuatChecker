import type { Prisma } from "@uyumkontrol/db";
import {
  IMPORT_ENTITIES,
  validateCondition,
  validateImportBundle,
  type ImportBundle,
  type ImportEntity,
  type ImportIssue,
} from "@uyumkontrol/shared";
import { auditContent } from "./audit";
import { loadParameterDefinitions } from "./parameters";
import type { Actor, ContentEntity, Db, Tx } from "./types";
import { resetReview } from "./workflow";

/**
 * Toplu içe aktarma (CSV/JSON → ImportBundle).
 * - Kayıtlar doğal anahtarla eşleşir (kod; madde için mevzuat kodu + numara; kural için ruleKey).
 * - Yeni kayıtlar draft girer; değişen kayıtların incelemesi sıfırlanır (draft).
 *   Yayımlanmış bir kural değişmişse yeni sürüm (draft) açılır.
 * - Değişmeyen kayıtlara dokunulmaz (yayımlanmış içerik yayımlanmış kalır).
 * - Hepsi ya da hiçbiri: herhangi bir hata varsa hiçbir değişiklik yazılmaz.
 * - dryRun: aynı hesaplama yapılır, sonunda geri alınır (önizleme).
 */

export interface EntitySummary {
  created: number;
  updated: number;
  unchanged: number;
}
export type ImportSummary = Record<ImportEntity, EntitySummary>;

export interface ImportResult {
  ok: boolean;
  dryRun: boolean;
  issues: ImportIssue[];
  summary: ImportSummary;
}

class Rollback extends Error {}

const emptySummary = (): ImportSummary =>
  Object.fromEntries(
    IMPORT_ENTITIES.map((e) => [e, { created: 0, updated: 0, unchanged: 0 }]),
  ) as ImportSummary;

/** Anahtar sırasından bağımsız JSON karşılaştırması. */
export function stableStringify(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(",")}]`;
  if (v && typeof v === "object") {
    if (v instanceof Date) return JSON.stringify(v.toISOString());
    const entries = Object.entries(v as Record<string, unknown>)
      .filter(([, x]) => x !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, x]) => `${JSON.stringify(k)}:${stableStringify(x)}`).join(",")}}`;
  }
  return JSON.stringify(v ?? null);
}

function differs(before: Record<string, unknown>, after: Record<string, unknown>): boolean {
  return Object.keys(after).some((k) => stableStringify(before[k]) !== stableStringify(after[k]));
}

const toDate = (s: string | null) => (s ? new Date(`${s}T00:00:00Z`) : null);

export async function applyImport(
  db: Db,
  actor: Actor,
  input: unknown,
  options: { dryRun: boolean },
): Promise<ImportResult> {
  const v = validateImportBundle(input);
  if (!v.ok)
    return { ok: false, dryRun: options.dryRun, issues: v.issues, summary: emptySummary() };

  const summary = emptySummary();
  const issues: ImportIssue[] = [];
  try {
    await db.$transaction(
      async (tx) => {
        await new Importer(tx, actor, v.bundle, summary, issues).run();
        if (issues.length || options.dryRun) throw new Rollback();
      },
      { timeout: 120_000, maxWait: 10_000 },
    );
  } catch (e) {
    if (!(e instanceof Rollback)) throw e;
  }
  return { ok: issues.length === 0, dryRun: options.dryRun, issues, summary };
}

class Importer {
  constructor(
    private tx: Tx,
    private actor: Actor,
    private b: ImportBundle,
    private summary: ImportSummary,
    private issues: ImportIssue[],
  ) {}

  async run() {
    await this.regulations();
    await this.articles();
    await this.controls();
    await this.controlArticleMaps();
    await this.deviceTypes();
    await this.vendors();
    await this.operations();
    await this.parameters();
    await this.rules();
  }

  private issue(entity: ImportEntity, row: number, message: string, field?: string) {
    this.issues.push({ entity, row, message, ...(field ? { field } : {}) });
  }

  private audit(
    entity: ContentEntity | "parameter" | "controlArticleMap" | "vendor",
    id: string,
    before: unknown,
    after: unknown,
  ) {
    return auditContent(this.tx, this.actor, "content.import", entity, id, before, after);
  }

  private async regulations() {
    for (const r of this.b.regulations) {
      const data = {
        ...r,
        gazetteDate: toDate(r.gazetteDate),
        effectiveDate: toDate(r.effectiveDate),
      };
      const before = await this.tx.regulation.findUnique({ where: { code: r.code } });
      if (!before) {
        const row = await this.tx.regulation.create({
          data: { ...data, createdById: this.actor.userId },
        });
        await this.audit("regulation", row.id, null, row);
        this.summary.regulations.created++;
      } else if (differs(before, data)) {
        const row = await this.tx.regulation.update({
          where: { id: before.id },
          data: { ...data, ...resetReview(before.status) },
        });
        await this.audit("regulation", row.id, before, row);
        this.summary.regulations.updated++;
      } else this.summary.regulations.unchanged++;
    }
  }

  private async articles() {
    for (const [i, a] of this.b.articles.entries()) {
      const reg = await this.tx.regulation.findUnique({ where: { code: a.regulationCode } });
      if (!reg) {
        this.issue("articles", i + 1, `Mevzuat bulunamadı: ${a.regulationCode}`, "regulationCode");
        continue;
      }
      const { regulationCode: _r, ...data } = a;
      const before = await this.tx.regulationArticle.findUnique({
        where: { regulationId_number: { regulationId: reg.id, number: a.number } },
      });
      if (!before) {
        const row = await this.tx.regulationArticle.create({
          data: { ...data, regulationId: reg.id, createdById: this.actor.userId },
        });
        await this.audit("article", row.id, null, row);
        this.summary.articles.created++;
      } else if (differs(before, data)) {
        const row = await this.tx.regulationArticle.update({
          where: { id: before.id },
          data: { ...data, ...resetReview(before.status) },
        });
        await this.audit("article", row.id, before, row);
        this.summary.articles.updated++;
      } else this.summary.articles.unchanged++;
    }
  }

  private async controls() {
    for (const c of this.b.controls) {
      const before = await this.tx.control.findUnique({ where: { code: c.code } });
      if (!before) {
        const row = await this.tx.control.create({
          data: { ...c, createdById: this.actor.userId },
        });
        await this.audit("control", row.id, null, row);
        this.summary.controls.created++;
      } else if (differs(before, c)) {
        const row = await this.tx.control.update({
          where: { id: before.id },
          data: { ...c, ...resetReview(before.status) },
        });
        await this.audit("control", row.id, before, row);
        this.summary.controls.updated++;
      } else this.summary.controls.unchanged++;
    }
  }

  private async controlArticleMaps() {
    for (const [i, m] of this.b.controlArticleMaps.entries()) {
      const control = await this.tx.control.findUnique({ where: { code: m.controlCode } });
      const article = await this.tx.regulationArticle.findFirst({
        where: { number: m.articleNumber, regulation: { code: m.regulationCode } },
      });
      if (!control)
        this.issue(
          "controlArticleMaps",
          i + 1,
          `Kontrol bulunamadı: ${m.controlCode}`,
          "controlCode",
        );
      if (!article) {
        this.issue(
          "controlArticleMaps",
          i + 1,
          `Madde bulunamadı: ${m.regulationCode} ${m.articleNumber}`,
          "articleNumber",
        );
      }
      if (!control || !article) continue;
      const key = { controlId_articleId: { controlId: control.id, articleId: article.id } };
      if (await this.tx.controlArticleMap.findUnique({ where: key })) {
        this.summary.controlArticleMaps.unchanged++;
        continue;
      }
      await this.tx.controlArticleMap.create({
        data: { controlId: control.id, articleId: article.id },
      });
      await this.tx.control.update({
        where: { id: control.id },
        data: resetReview(control.status),
      });
      control.status = "draft";
      await this.audit("controlArticleMap", control.id, null, { articleId: article.id });
      this.summary.controlArticleMaps.created++;
    }
  }

  private async deviceTypes() {
    for (const d of this.b.deviceTypes) {
      const before = await this.tx.deviceType.findUnique({ where: { code: d.code } });
      if (!before) {
        const row = await this.tx.deviceType.create({
          data: { ...d, createdById: this.actor.userId },
        });
        await this.audit("deviceType", row.id, null, row);
        this.summary.deviceTypes.created++;
      } else if (differs(before, d)) {
        const row = await this.tx.deviceType.update({
          where: { id: before.id },
          data: { ...d, ...resetReview(before.status) },
        });
        await this.audit("deviceType", row.id, before, row);
        this.summary.deviceTypes.updated++;
      } else this.summary.deviceTypes.unchanged++;
    }
  }

  private async vendors() {
    for (const d of this.b.vendors) {
      const before = await this.tx.vendor.findUnique({ where: { code: d.code } });
      if (!before) {
        const row = await this.tx.vendor.create({ data: d });
        await this.audit("vendor", row.id, null, row);
        this.summary.vendors.created++;
      } else if (differs(before, d)) {
        const row = await this.tx.vendor.update({ where: { id: before.id }, data: d });
        await this.audit("vendor", row.id, before, row);
        this.summary.vendors.updated++;
      } else this.summary.vendors.unchanged++;
    }
  }

  private async operations() {
    for (const [i, o] of this.b.operations.entries()) {
      const dt = await this.tx.deviceType.findUnique({ where: { code: o.deviceTypeCode } });
      if (!dt) {
        this.issue(
          "operations",
          i + 1,
          `Cihaz tipi bulunamadı: ${o.deviceTypeCode}`,
          "deviceTypeCode",
        );
        continue;
      }
      let vendorId: string | null = null;
      if (o.vendorCode) {
        const vendor = await this.tx.vendor.findUnique({ where: { code: o.vendorCode } });
        if (!vendor) {
          this.issue("operations", i + 1, `Üretici bulunamadı: ${o.vendorCode}`, "vendorCode");
          continue;
        }
        vendorId = vendor.id;
      }
      const data = {
        code: o.code,
        name: o.name,
        description: o.description,
        deviceTypeId: dt.id,
        vendorId,
      };
      const before = await this.tx.operation.findUnique({ where: { code: o.code } });
      if (!before) {
        const row = await this.tx.operation.create({
          data: { ...data, createdById: this.actor.userId },
        });
        await this.audit("operation", row.id, null, row);
        this.summary.operations.created++;
      } else if (differs(before, data)) {
        const row = await this.tx.operation.update({
          where: { id: before.id },
          data: { ...data, ...resetReview(before.status) },
        });
        await this.audit("operation", row.id, before, row);
        this.summary.operations.updated++;
      } else this.summary.operations.unchanged++;
    }
  }

  private async parameters() {
    for (const [i, p] of this.b.parameters.entries()) {
      const op = await this.tx.operation.findUnique({ where: { code: p.operationCode } });
      if (!op) {
        this.issue("parameters", i + 1, `İşlem bulunamadı: ${p.operationCode}`, "operationCode");
        continue;
      }
      const data = {
        label: p.label,
        type: p.type,
        options: p.options as Prisma.InputJsonValue,
        required: p.required,
        order: p.order,
        helpText: p.helpText ?? null,
      };
      const key = { operationId_key: { operationId: op.id, key: p.key } };
      const before = await this.tx.operationParameter.findUnique({ where: key });
      if (before && !differs(before, data)) {
        this.summary.parameters.unchanged++;
        continue;
      }
      const row = await this.tx.operationParameter.upsert({
        where: key,
        create: { operationId: op.id, key: p.key, ...data },
        update: data,
      });
      await this.tx.operation.update({ where: { id: op.id }, data: resetReview(op.status) });
      await this.audit("parameter", row.id, before, row);
      this.summary.parameters[before ? "updated" : "created"]++;
    }
  }

  private async rules() {
    for (const [i, r] of this.b.rules.entries()) {
      const op = await this.tx.operation.findUnique({ where: { code: r.operationCode } });
      const control = await this.tx.control.findUnique({ where: { code: r.controlCode } });
      if (!op) this.issue("rules", i + 1, `İşlem bulunamadı: ${r.operationCode}`, "operationCode");
      if (!control)
        this.issue("rules", i + 1, `Kontrol bulunamadı: ${r.controlCode}`, "controlCode");
      if (!op || !control) continue;

      const v = validateCondition(r.conditions, await loadParameterDefinitions(this.tx, op.id));
      if (!v.ok) {
        for (const iss of v.issues) {
          this.issue("rules", i + 1, iss.message, `conditions${iss.path ? `.${iss.path}` : ""}`);
        }
        continue;
      }

      const data = {
        operationId: op.id,
        controlId: control.id,
        conditions: r.conditions as Prisma.InputJsonValue,
        outcome: r.outcome,
        mustDo: r.mustDo,
        mustNotDo: r.mustNotDo,
        evidenceRequired: r.evidenceRequired,
        priority: r.priority,
        rationale: r.rationale,
      };
      const versions = await this.tx.rule.findMany({
        where: { ruleKey: r.ruleKey },
        orderBy: { version: "desc" },
      });
      const open = versions.find((x) => x.status === "draft" || x.status === "reviewed");
      const latest = versions[0];

      if (!latest) {
        const row = await this.tx.rule.create({
          data: { ruleKey: r.ruleKey, version: 1, ...data, createdById: this.actor.userId },
        });
        await this.audit("rule", row.id, null, row);
        this.summary.rules.created++;
      } else if (open) {
        if (!differs(open, data)) {
          this.summary.rules.unchanged++;
          continue;
        }
        const row = await this.tx.rule.update({
          where: { id: open.id },
          data: { ...data, ...resetReview(open.status) },
        });
        await this.audit("rule", row.id, open, row);
        this.summary.rules.updated++;
      } else if (differs(latest, data)) {
        const row = await this.tx.rule.create({
          data: {
            ruleKey: r.ruleKey,
            version: latest.version + 1,
            ...data,
            createdById: this.actor.userId,
          },
        });
        await this.audit("rule", row.id, latest, row);
        this.summary.rules.updated++;
      } else this.summary.rules.unchanged++;
    }
  }
}
