"use server";

import {
  applyImport,
  bulkTransitionArticles,
  createArticle,
  createControl,
  createDeviceType,
  createOperation,
  createRegulation,
  createRule,
  createRuleVersion,
  deleteDraft,
  deleteParameter,
  setControlArticles,
  transitionStatus,
  updateArticle,
  updateControl,
  updateDeviceType,
  updateOperation,
  updateRegulation,
  updateRuleDraft,
  upsertParameter,
  type Actor,
  type ContentEntity,
  type ImportResult,
} from "@uyumkontrol/content";
import { getPrisma } from "@uyumkontrol/db";
import {
  csvRowsToBundle,
  IMPORT_ENTITIES,
  type ContentStatus,
  type ImportEntity,
  type RegulationKind,
} from "@uyumkontrol/shared";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import Papa from "papaparse";
import {
  bool,
  FormInputError,
  int,
  json,
  lines,
  optStr,
  runAction,
  str,
  type ActionState,
} from "@/server/action";
import { requirePlatformAdmin } from "@/server/session";

async function actor(): Promise<Actor> {
  const session = await requirePlatformAdmin();
  return { userId: session.user.id };
}

const db = () => getPrisma();
const done = () => revalidatePath("/admin", "layout");

// ─── İnceleme akışı ───

export async function transitionAction(
  entity: ContentEntity,
  id: string,
  to: ContentStatus,
  _prev: ActionState,
): Promise<ActionState> {
  const a = await actor();
  const r = await runAction(() => transitionStatus(db(), a, entity, id, to));
  done();
  return r;
}

export async function deleteDraftAction(
  entity: ContentEntity,
  id: string,
  redirectTo: string,
  _prev: ActionState,
): Promise<ActionState> {
  const a = await actor();
  const r = await runAction(() => deleteDraft(db(), a, entity, id));
  if (r?.ok) {
    done();
    redirect(redirectTo);
  }
  return r;
}

// ─── Mevzuat ve maddeler ───

/** Bir mevzuatın tüm taslak maddelerini incelendi / incelenmiş maddelerini yayımlandı yapar. */
export async function bulkArticlesAction(
  regulationId: string,
  to: "reviewed" | "published",
  _prev: ActionState,
): Promise<ActionState> {
  const a = await actor();
  const r = await runAction(async () => {
    await bulkTransitionArticles(db(), a, regulationId, to);
  });
  done();
  return r;
}

const regulationInput = (fd: FormData) => ({
  code: str(fd, "code"),
  name: str(fd, "name"),
  // Geçerliliği servisteki zod şeması doğrular.
  kind: (str(fd, "kind") || undefined) as RegulationKind | undefined,
  issuer: str(fd, "issuer"),
  version: optStr(fd, "version"),
  gazetteDate: optStr(fd, "gazetteDate"),
  effectiveDate: optStr(fd, "effectiveDate"),
  sourceUrl: optStr(fd, "sourceUrl"),
  license: optStr(fd, "license"),
  attribution: optStr(fd, "attribution"),
  sourceSha256: optStr(fd, "sourceSha256"),
  notes: optStr(fd, "notes"),
});

export async function saveRegulationAction(
  id: string | null,
  _prev: ActionState,
  fd: FormData,
): Promise<ActionState> {
  const a = await actor();
  let createdId: string | null = null;
  const r = await runAction(async () => {
    if (id) await updateRegulation(db(), a, id, regulationInput(fd));
    else createdId = (await createRegulation(db(), a, regulationInput(fd))).id;
  });
  done();
  if (createdId) redirect(`/admin/mevzuat/${createdId}`);
  return r;
}

const articleInput = (regulationId: string, fd: FormData) => ({
  regulationId,
  number: str(fd, "number"),
  sortOrder: int(fd, "sortOrder"),
  level: str(fd, "level") === "" ? null : int(fd, "level"),
  repealed: bool(fd, "repealed"),
  title: str(fd, "title"),
  body: str(fd, "body"),
  summary: optStr(fd, "summary"),
  sourceUrl: optStr(fd, "sourceUrl"),
});

export async function saveArticleAction(
  regulationId: string,
  id: string | null,
  _prev: ActionState,
  fd: FormData,
): Promise<ActionState> {
  const a = await actor();
  let createdId: string | null = null;
  const r = await runAction(async () => {
    if (id) await updateArticle(db(), a, id, articleInput(regulationId, fd));
    else createdId = (await createArticle(db(), a, articleInput(regulationId, fd))).id;
  });
  done();
  if (createdId) redirect(`/admin/maddeler/${createdId}`);
  return r;
}

// ─── Kontroller ───

const controlInput = (fd: FormData) => ({
  code: str(fd, "code"),
  title: str(fd, "title"),
  description: str(fd, "description"),
  category: str(fd, "category"),
});

export async function saveControlAction(
  id: string | null,
  _prev: ActionState,
  fd: FormData,
): Promise<ActionState> {
  const a = await actor();
  let createdId: string | null = null;
  const r = await runAction(async () => {
    if (id) await updateControl(db(), a, id, controlInput(fd));
    else createdId = (await createControl(db(), a, controlInput(fd))).id;
  });
  done();
  if (createdId) redirect(`/admin/kontroller/${createdId}`);
  return r;
}

export async function saveControlArticlesAction(
  controlId: string,
  _prev: ActionState,
  fd: FormData,
): Promise<ActionState> {
  const a = await actor();
  const ids = fd.getAll("articleIds").map(String);
  const r = await runAction(() => setControlArticles(db(), a, controlId, ids));
  done();
  return r;
}

// ─── Cihaz tipleri ───

export async function saveDeviceTypeAction(
  id: string | null,
  _prev: ActionState,
  fd: FormData,
): Promise<ActionState> {
  const a = await actor();
  const input = { code: str(fd, "code"), name: str(fd, "name") };
  let createdId: string | null = null;
  const r = await runAction(async () => {
    if (id) await updateDeviceType(db(), a, id, input);
    else createdId = (await createDeviceType(db(), a, input)).id;
  });
  done();
  if (createdId) redirect(`/admin/cihaz-tipleri/${createdId}`);
  return r;
}

// ─── İşlemler ve parametreler ───

const operationInput = (fd: FormData) => ({
  code: str(fd, "code"),
  name: str(fd, "name"),
  description: optStr(fd, "description"),
  deviceTypeId: str(fd, "deviceTypeId"),
  vendorId: optStr(fd, "vendorId"),
});

export async function saveOperationAction(
  id: string | null,
  _prev: ActionState,
  fd: FormData,
): Promise<ActionState> {
  const a = await actor();
  let createdId: string | null = null;
  const r = await runAction(async () => {
    if (id) await updateOperation(db(), a, id, operationInput(fd));
    else createdId = (await createOperation(db(), a, operationInput(fd))).id;
  });
  done();
  if (createdId) redirect(`/admin/islemler/${createdId}`);
  return r;
}

export async function saveParameterAction(
  operationId: string,
  _prev: ActionState,
  fd: FormData,
): Promise<ActionState> {
  const a = await actor();
  const options = lines(fd, "options").map((line) => {
    const [value = "", ...label] = line.split("|");
    return { value: value.trim(), label: (label.join("|") || value).trim() };
  });
  const r = await runAction(async () => {
    await upsertParameter(db(), a, operationId, {
      key: str(fd, "key"),
      label: str(fd, "label"),
      type: str(fd, "type") as "enum",
      options,
      required: bool(fd, "required"),
      order: int(fd, "order"),
      helpText: optStr(fd, "helpText"),
    });
  });
  done();
  return r;
}

export async function deleteParameterAction(
  parameterId: string,
  _prev: ActionState,
): Promise<ActionState> {
  const a = await actor();
  const r = await runAction(() => deleteParameter(db(), a, parameterId));
  done();
  return r;
}

// ─── Kurallar ───

const ruleBody = (fd: FormData) => ({
  operationId: str(fd, "operationId"),
  controlId: str(fd, "controlId"),
  conditions: json(fd, "conditions"),
  outcome: str(fd, "outcome") as "risky",
  mustDo: lines(fd, "mustDo"),
  mustNotDo: lines(fd, "mustNotDo"),
  evidenceRequired: lines(fd, "evidenceRequired"),
  priority: int(fd, "priority"),
  rationale: optStr(fd, "rationale"),
});

export async function saveRuleAction(
  id: string | null,
  _prev: ActionState,
  fd: FormData,
): Promise<ActionState> {
  const a = await actor();
  let createdId: string | null = null;
  const r = await runAction(async () => {
    if (id) await updateRuleDraft(db(), a, id, ruleBody(fd));
    else
      createdId = (await createRule(db(), a, { ruleKey: str(fd, "ruleKey"), ...ruleBody(fd) })).id;
  });
  done();
  if (createdId) redirect(`/admin/kurallar/${createdId}`);
  return r;
}

export async function newRuleVersionAction(
  ruleKey: string,
  _prev: ActionState,
): Promise<ActionState> {
  const a = await actor();
  let id: string | null = null;
  const r = await runAction(async () => {
    id = (await createRuleVersion(db(), a, ruleKey)).id;
  });
  done();
  if (id) redirect(`/admin/kurallar/${id}`);
  return r;
}

// ─── İçe aktarma ───

export type ImportActionState = (ImportResult & { error?: undefined }) | { error: string } | null;

async function readImportInput(fd: FormData): Promise<unknown> {
  const file = fd.get("file");
  const pasted = str(fd, "content");
  const text = file instanceof File && file.size > 0 ? await file.text() : pasted;
  if (!text) throw new FormInputError("validation");

  if (str(fd, "format") === "json") {
    try {
      return JSON.parse(text);
    } catch {
      throw new FormInputError("invalid_json");
    }
  }
  const entity = str(fd, "entity") as ImportEntity;
  if (!IMPORT_ENTITIES.includes(entity)) throw new FormInputError("validation");
  const parsed = Papa.parse<Record<string, string>>(text.replace(/^\uFEFF/, ""), {
    header: true,
    skipEmptyLines: "greedy",
  });
  const { bundle, issues } = csvRowsToBundle(entity, parsed.data);
  if (issues.length) return { __issues: issues };
  return bundle;
}

export async function importAction(
  _prev: ImportActionState,
  fd: FormData,
): Promise<ImportActionState> {
  const a = await actor();
  const dryRun = str(fd, "mode") !== "apply";
  try {
    const input = await readImportInput(fd);
    if (input && typeof input === "object" && "__issues" in input) {
      return {
        ok: false,
        dryRun,
        issues: (input as { __issues: ImportResult["issues"] }).__issues,
        summary: Object.fromEntries(
          IMPORT_ENTITIES.map((e) => [e, { created: 0, updated: 0, unchanged: 0 }]),
        ) as ImportResult["summary"],
      };
    }
    const result = await applyImport(db(), a, input, { dryRun });
    if (!dryRun && result.ok) done();
    return result;
  } catch (e) {
    if (e instanceof FormInputError) return { error: e.key };
    console.error(e);
    return { error: "unknown" };
  }
}
