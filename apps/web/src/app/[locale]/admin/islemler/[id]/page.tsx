import { parseOptions } from "@uyumkontrol/content";
import { getPrisma } from "@uyumkontrol/db";
import { PARAMETER_TYPES } from "@uyumkontrol/shared";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteParameterAction, saveParameterAction } from "@/app/[locale]/admin/actions";
import { ActionForm } from "@/components/admin/action-form";
import { Field } from "@/components/admin/field";
import { OperationForm } from "@/components/admin/operation-form";
import { PageHeader, Section } from "@/components/admin/page-header";
import { StatusBadge } from "@/components/admin/status-badge";
import { WorkflowActions } from "@/components/admin/workflow-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";

export default async function OperationPage({
  params,
}: PageProps<"/[locale]/admin/islemler/[id]">) {
  const { id } = await params;
  const t = await getTranslations("Admin");
  const tType = await getTranslations("ParamType");
  const tOutcome = await getTranslations("Outcome");
  const o = await getPrisma().operation.findUnique({
    where: { id },
    include: {
      parameters: { orderBy: [{ order: "asc" }, { key: "asc" }] },
      rules: { orderBy: [{ ruleKey: "asc" }, { version: "desc" }], include: { control: true } },
    },
  });
  if (!o) notFound();

  return (
    <>
      <PageHeader
        title={`${o.code} — ${o.name}`}
        back={{ href: "/admin/islemler", label: t("operations.title") }}
      />
      <WorkflowActions
        entity="operation"
        id={o.id}
        status={o.status}
        publishedAt={o.publishedAt}
        reviewedAt={o.reviewedAt}
        deleteRedirect="/admin/islemler"
      />
      <p className="my-4 text-xs text-muted-foreground">{t("workflow.editResetsReview")}</p>
      <OperationForm operation={o} />

      <Section title={t("operations.parameters")}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("operations.paramKey")}</TableHead>
              <TableHead>{t("operations.paramLabel")}</TableHead>
              <TableHead>{t("operations.paramType")}</TableHead>
              <TableHead>{t("operations.paramOptions")}</TableHead>
              <TableHead>{t("operations.paramRequired")}</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {o.parameters.map((p) => (
              <TableRow key={p.id}>
                <TableCell>
                  <code>{p.key}</code>
                </TableCell>
                <TableCell>{p.label}</TableCell>
                <TableCell>{tType(p.type)}</TableCell>
                <TableCell className="text-xs">
                  {parseOptions(p.options)
                    .map((x) => x.value)
                    .join(", ")}
                </TableCell>
                <TableCell>{p.required ? t("common.yes") : t("common.no")}</TableCell>
                <TableCell>
                  <ActionForm
                    action={deleteParameterAction.bind(null, p.id)}
                    submitLabel={t("common.delete")}
                    variant="outline"
                    className="flex items-center gap-2"
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        <details className="rounded-md border p-4" open={o.parameters.length === 0}>
          <summary className="cursor-pointer text-sm font-medium">
            {t("operations.addParameter")}
          </summary>
          <ActionForm
            action={saveParameterAction.bind(null, o.id)}
            submitLabel={t("common.save")}
            className="mt-4 flex flex-col gap-4"
            testId="parameter-form"
          >
            <p className="text-xs text-muted-foreground">{t("operations.paramKeyHelp")}</p>
            <div className="grid gap-4 md:grid-cols-3">
              <Field label={t("operations.paramKey")} htmlFor="p-key">
                <Input id="p-key" name="key" required pattern="[a-z][a-z0-9_]*" />
              </Field>
              <Field label={t("operations.paramLabel")} htmlFor="p-label">
                <Input id="p-label" name="label" required />
              </Field>
              <Field label={t("operations.paramType")} htmlFor="p-type">
                <NativeSelect id="p-type" name="type" required>
                  {PARAMETER_TYPES.map((pt) => (
                    <option key={pt} value={pt}>
                      {tType(pt)}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            </div>
            <Field
              label={t("operations.paramOptions")}
              htmlFor="p-options"
              hint={t("operations.paramOptionsHelp")}
            >
              <Textarea id="p-options" name="options" placeholder={"access|Access\ntrunk|Trunk"} />
            </Field>
            <div className="grid gap-4 md:grid-cols-3">
              <Field label={t("operations.paramOrder")} htmlFor="p-order">
                <Input
                  id="p-order"
                  name="order"
                  type="number"
                  defaultValue={o.parameters.length + 1}
                />
              </Field>
              <Field label={t("operations.paramHelp")} htmlFor="p-help">
                <Input id="p-help" name="helpText" />
              </Field>
              <label className="flex items-center gap-2 self-end pb-2 text-sm">
                <input type="checkbox" name="required" defaultChecked />{" "}
                {t("operations.paramRequired")}
              </label>
            </div>
          </ActionForm>
        </details>
      </Section>

      <Section title={t("operations.rules")}>
        <div>
          <Button asChild variant="outline" size="sm">
            <Link href={`/admin/kurallar/yeni?operationId=${o.id}`}>{t("rules.new")}</Link>
          </Button>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("rules.ruleKey")}</TableHead>
              <TableHead>{t("rules.version")}</TableHead>
              <TableHead>{t("rules.control")}</TableHead>
              <TableHead>{t("rules.outcome")}</TableHead>
              <TableHead>{t("common.status")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {o.rules.map((r) => (
              <TableRow key={r.id}>
                <TableCell>
                  <Link className="font-medium hover:underline" href={`/admin/kurallar/${r.id}`}>
                    {r.ruleKey}
                  </Link>
                </TableCell>
                <TableCell>v{r.version}</TableCell>
                <TableCell>{r.control.code}</TableCell>
                <TableCell>{tOutcome(r.outcome)}</TableCell>
                <TableCell>
                  <StatusBadge status={r.status} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Section>
    </>
  );
}
