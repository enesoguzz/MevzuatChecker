import { getPrisma } from "@uyumkontrol/db";
import { getTranslations } from "next-intl/server";
import { saveOrgAction } from "@/app/[locale]/admin/kurumlar/actions";
import { Input } from "@/components/ui/input";
import { ActionForm } from "./action-form";
import { Field } from "./field";

export interface OrgFormValue {
  id: string;
  name: string;
  slug: string;
  profile: {
    sector: string | null;
    isCriticalInfrastructure: boolean;
    criticalInfrastructureSector: string | null;
    processesPersonalData: boolean;
    regulations: string[];
  } | null;
}

/** Kurum ve kurum profili formu. Mevzuat listesi arşivlenmemiş tüm mevzuatlardır. */
export async function OrgForm({ org }: { org?: OrgFormValue }) {
  const t = await getTranslations("Admin");
  const regs = await getPrisma().regulation.findMany({
    where: { status: { not: "archived" } },
    orderBy: { code: "asc" },
    select: { code: true, name: true, status: true },
  });
  const p = org?.profile;
  const selected = new Set(p?.regulations ?? []);
  return (
    <ActionForm
      action={saveOrgAction.bind(null, org?.id ?? null)}
      submitLabel={org ? t("common.save") : t("common.create")}
      testId="org-form"
    >
      <div className="grid gap-4 md:grid-cols-2">
        <Field label={t("orgs.name")} htmlFor="name">
          <Input id="name" name="name" defaultValue={org?.name} required minLength={2} />
        </Field>
        <Field label={t("orgs.slug")} htmlFor="slug" hint={org ? undefined : t("orgs.slugHint")}>
          <Input
            id="slug"
            name="slug"
            defaultValue={org?.slug}
            required
            disabled={!!org}
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
          />
        </Field>
        <Field label={t("orgs.sector")} htmlFor="sector">
          <Input id="sector" name="sector" defaultValue={p?.sector ?? ""} />
        </Field>
        <Field label={t("orgs.criticalSector")} htmlFor="criticalSector">
          <Input
            id="criticalSector"
            name="criticalSector"
            defaultValue={p?.criticalInfrastructureSector ?? ""}
          />
        </Field>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="critical" defaultChecked={p?.isCriticalInfrastructure} />
        {t("orgs.critical")}
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="personal" defaultChecked={p?.processesPersonalData} />
        {t("orgs.personal")}
      </label>
      <fieldset className="flex flex-col gap-1.5 rounded-md border p-4">
        <legend className="px-1 text-sm font-semibold">{t("orgs.regulations")}</legend>
        <p className="mb-1 text-xs text-muted-foreground">{t("orgs.regulationsHint")}</p>
        <div className="grid gap-1.5 md:grid-cols-2">
          {regs.map((r) => (
            <label key={r.code} className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                name="reg"
                value={r.code}
                defaultChecked={selected.has(r.code)}
                className="mt-1"
              />
              <span>
                <span className="font-medium">{r.code}</span> — {r.name}
                {r.status !== "published" && (
                  <span className="ml-1 text-xs text-amber-700">({t("orgs.notPublished")})</span>
                )}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
    </ActionForm>
  );
}
