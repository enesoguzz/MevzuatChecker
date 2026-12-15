import type { Prisma } from "@uyumkontrol/db";
import { codeSchema, conditionSchema, outcomeSchema, validateCondition } from "@uyumkontrol/shared";
import { z } from "zod";
import { auditContent } from "./audit";
import { ContentError } from "./errors";
import { loadParameterDefinitions } from "./parameters";
import type { Actor, Db, Tx } from "./types";
import { resetReview } from "./workflow";

/**
 * Kurallar sürümlenir. Her sürüm ayrı satırdır; yayımlanmış/arşivlenmiş sürümler değiştirilemez
 * (DB trigger'ı da engeller). Değişiklik için yeni sürüm (draft) açılır; o sürüm yayımlanınca
 * önceki yayımlanmış sürüm arşivlenir.
 */

const textList = z.array(z.string().trim().min(1)).default([]);

export const ruleBodySchema = z.object({
  operationId: z.string().min(1),
  controlId: z.string().min(1),
  conditions: conditionSchema,
  outcome: outcomeSchema,
  mustDo: textList,
  mustNotDo: textList,
  evidenceRequired: textList,
  priority: z.number().int().default(0),
  rationale: z
    .string()
    .trim()
    .nullish()
    .transform((s) => (s ? s : null)),
});
export const ruleCreateSchema = ruleBodySchema.extend({ ruleKey: codeSchema });

export type RuleBodyInput = z.input<typeof ruleBodySchema>;
export type RuleCreateInput = z.input<typeof ruleCreateSchema>;

export async function assertValidConditions(tx: Tx, operationId: string, conditions: unknown) {
  const params = await loadParameterDefinitions(tx, operationId);
  const v = validateCondition(conditions, params);
  if (!v.ok) {
    throw new ContentError("invalid_conditions", "Koşul işlem parametreleriyle uyumsuz", v.issues);
  }
}

function ruleData(d: z.output<typeof ruleBodySchema>) {
  return { ...d, conditions: d.conditions as Prisma.InputJsonValue };
}

export async function createRule(db: Db, actor: Actor, input: RuleCreateInput) {
  const d = ruleCreateSchema.parse(input);
  return db.$transaction(async (tx) => {
    if (await tx.rule.findFirst({ where: { ruleKey: d.ruleKey } })) {
      throw new ContentError("conflict", `Kural anahtarı zaten var: ${d.ruleKey}`);
    }
    await assertValidConditions(tx, d.operationId, d.conditions);
    const { ruleKey, ...body } = d;
    const row = await tx.rule.create({
      data: { ruleKey, version: 1, ...ruleData(body), createdById: actor.userId },
    });
    await auditContent(tx, actor, "content.create", "rule", row.id, null, row);
    return row;
  });
}

/** Açık (draft/reviewed) bir kural sürümünü günceller; reviewed ise tekrar draft olur. */
export async function updateRuleDraft(db: Db, actor: Actor, id: string, input: RuleBodyInput) {
  const d = ruleBodySchema.parse(input);
  return db.$transaction(async (tx) => {
    const before = await tx.rule.findUnique({ where: { id } });
    if (!before) throw new ContentError("not_found", "Kural bulunamadı");
    if (before.status === "published" || before.status === "archived") {
      throw new ContentError(
        "immutable",
        "Yayımlanmış kural sürümü değiştirilemez; yeni sürüm açın",
      );
    }
    await assertValidConditions(tx, d.operationId, d.conditions);
    const row = await tx.rule.update({
      where: { id },
      data: { ...ruleData(d), ...resetReview(before.status) },
    });
    await auditContent(tx, actor, "content.update", "rule", id, before, row);
    return row;
  });
}

/**
 * Kural anahtarı için yeni taslak sürüm açar (son sürümün kopyası). Zaten açık bir sürüm varsa onu döndürür.
 */
export async function createRuleVersion(db: Db, actor: Actor, ruleKey: string) {
  return db.$transaction(async (tx) => {
    const open = await tx.rule.findFirst({
      where: { ruleKey, status: { in: ["draft", "reviewed"] } },
    });
    if (open) return open;
    const latest = await tx.rule.findFirst({ where: { ruleKey }, orderBy: { version: "desc" } });
    if (!latest) throw new ContentError("not_found", "Kural bulunamadı");

    const row = await tx.rule.create({
      data: {
        ruleKey,
        version: latest.version + 1,
        operationId: latest.operationId,
        controlId: latest.controlId,
        conditions: latest.conditions as Prisma.InputJsonValue,
        outcome: latest.outcome,
        mustDo: latest.mustDo,
        mustNotDo: latest.mustNotDo,
        evidenceRequired: latest.evidenceRequired,
        priority: latest.priority,
        rationale: latest.rationale,
        createdById: actor.userId,
      },
    });
    await auditContent(tx, actor, "content.new_version", "rule", row.id, { from: latest.id }, row);
    return row;
  });
}
