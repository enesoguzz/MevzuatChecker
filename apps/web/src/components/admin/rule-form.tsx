import { getPrisma, type Rule } from "@uyumkontrol/db";
import { loadParameterDefinitions } from "@uyumkontrol/content";
import { ORG_PROFILE_FIELDS, OUTCOMES } from "@uyumkontrol/shared";
import { getTranslations } from "next-intl/server";
import { saveRuleAction } from "@/app/[locale]/admin/actions";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { ActionForm } from "./action-form";
import { Field } from "./field";

export async function RuleForm({
  rule,
  defaultOperationId,
  readOnly = false,
}: {
  rule?: Rule;
  defaultOperationId?: string;
  readOnly?: boolean;
}) {
  const t = await getTranslations("Admin");
  const tOutcome = await getTranslations("Outcome");
  const db = getPrisma();
  const [operations, controls] = await Promise.all([
    db.operation.findMany({ orderBy: { code: "asc" }, where: { status: { not: "archived" } } }),
    db.control.findMany({ orderBy: { code: "asc" }, where: { status: { not: "archived" } } }),
  ]);
  const opId = rule?.operationId ?? defaultOperationId;
  const params = opId ? await loadParameterDefinitions(db, opId) : [];
  const r = rule;

  const fields = (
    <fieldset disabled={readOnly} className="flex flex-col gap-4 disabled:opacity-80">
      <div className="grid gap-4 md:grid-cols-3">
        <Field label={t("rules.ruleKey")} htmlFor="ruleKey">
          <Input id="ruleKey" name="ruleKey" defaultValue={r?.ruleKey} required disabled={!!r} />
        </Field>
        <Field label={t("rules.operation")} htmlFor="operationId">
          <NativeSelect id="operationId" name="operationId" defaultValue={opId ?? ""} required>
            <option value="">{t("common.select")}</option>
            {operations.map((o) => (
              <option key={o.id} value={o.id}>
                {o.code} — {o.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label={t("rules.control")} htmlFor="controlId">
          <NativeSelect id="controlId" name="controlId" defaultValue={r?.controlId ?? ""} required>
            <option value="">{t("common.select")}</option>
            {controls.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.title}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label={t("rules.outcome")} htmlFor="outcome">
          <NativeSelect
            id="outcome"
            name="outcome"
            defaultValue={r?.outcome ?? "conditional"}
            required
          >
            {OUTCOMES.map((o) => (
              <option key={o} value={o}>
                {tOutcome(o)}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label={t("rules.priority")} htmlFor="priority" hint={t("rules.priorityHelp")}>
          <Input id="priority" name="priority" type="number" defaultValue={r?.priority ?? 0} />
        </Field>
      </div>
      <Field label={t("rules.conditions")} htmlFor="conditions" hint={t("rules.conditionsHelp")}>
        <Textarea
          id="conditions"
          name="conditions"
          rows={8}
          className="font-mono text-xs"
          defaultValue={JSON.stringify(r?.conditions ?? { all: [] }, null, 2)}
          required
        />
      </Field>
      <div className="rounded-md bg-muted/50 p-3 text-xs">
        <p className="mb-1 font-medium">{t("rules.availableFields")}</p>
        <ul className="grid gap-x-6 gap-y-0.5 md:grid-cols-2">
          {params.map((p) => (
            <li key={p.key}>
              <code>params.{p.key}</code> ({p.type}
              {p.options.length ? `: ${p.options.map((x) => x.value).join(", ")}` : ""})
            </li>
          ))}
          {Object.entries(ORG_PROFILE_FIELDS).map(([k, v]) => (
            <li key={k}>
              <code>org.{k}</code> ({v.type})
            </li>
          ))}
        </ul>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Field label={t("rules.mustDo")} htmlFor="mustDo" hint={t("common.onePerLine")}>
          <Textarea id="mustDo" name="mustDo" rows={5} defaultValue={r?.mustDo.join("\n")} />
        </Field>
        <Field label={t("rules.mustNotDo")} htmlFor="mustNotDo" hint={t("common.onePerLine")}>
          <Textarea
            id="mustNotDo"
            name="mustNotDo"
            rows={5}
            defaultValue={r?.mustNotDo.join("\n")}
          />
        </Field>
        <Field
          label={t("rules.evidenceRequired")}
          htmlFor="evidenceRequired"
          hint={t("common.onePerLine")}
        >
          <Textarea
            id="evidenceRequired"
            name="evidenceRequired"
            rows={5}
            defaultValue={r?.evidenceRequired.join("\n")}
          />
        </Field>
      </div>
      <Field label={t("rules.rationale")} htmlFor="rationale">
        <Textarea id="rationale" name="rationale" defaultValue={r?.rationale ?? ""} />
      </Field>
    </fieldset>
  );

  if (readOnly) return <div className="flex flex-col gap-4">{fields}</div>;
  return (
    <ActionForm
      action={saveRuleAction.bind(null, r?.id ?? null)}
      submitLabel={r ? t("common.save") : t("common.create")}
    >
      {fields}
    </ActionForm>
  );
}
