"use client";

import { CSV_COLUMNS, IMPORT_ENTITIES, type ImportEntity } from "@uyumkontrol/shared";
import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { Field } from "@/components/admin/field";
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
import { importAction } from "../actions";

export function ImportForm() {
  const t = useTranslations("Admin");
  const [state, action, pending] = useActionState(importAction, null);
  const [format, setFormat] = useState<"json" | "csv">("json");
  const [entity, setEntity] = useState<ImportEntity>("operations");

  return (
    <div className="flex flex-col gap-6">
      <form action={action} className="flex flex-col gap-4" data-testid="import-form">
        <div className="grid gap-4 md:grid-cols-3">
          <Field label={t("import.format")} htmlFor="format">
            <NativeSelect
              id="format"
              name="format"
              value={format}
              onChange={(e) => setFormat(e.target.value as "json" | "csv")}
            >
              <option value="json">{t("import.json")}</option>
              <option value="csv">{t("import.csv")}</option>
            </NativeSelect>
          </Field>
          {format === "csv" && (
            <Field label={t("import.entity")} htmlFor="entity">
              <NativeSelect
                id="entity"
                name="entity"
                value={entity}
                onChange={(e) => setEntity(e.target.value as ImportEntity)}
              >
                {IMPORT_ENTITIES.map((e) => (
                  <option key={e} value={e}>
                    {t(`import.entities.${e}`)}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          )}
          <Field label={t("import.file")} htmlFor="file">
            <Input
              id="file"
              name="file"
              type="file"
              accept={format === "json" ? ".json" : ".csv"}
            />
          </Field>
        </div>
        {format === "csv" && (
          <p className="text-xs text-muted-foreground">
            {t("import.columns")}: <code>{CSV_COLUMNS[entity].join(",")}</code>
          </p>
        )}
        <Field label={t("import.orPaste")} htmlFor="content">
          <Textarea id="content" name="content" rows={8} className="font-mono text-xs" />
        </Field>
        <p className="text-xs text-muted-foreground">{t("import.templates")}</p>
        <div className="flex gap-3">
          <Button type="submit" name="mode" value="preview" variant="outline" disabled={pending}>
            {t("import.preview")}
          </Button>
          <Button type="submit" name="mode" value="apply" disabled={pending}>
            {t("import.apply")}
          </Button>
        </div>
      </form>

      {state?.error !== undefined && state && "error" in state && state.error && (
        <p role="alert" className="text-sm text-red-700">
          {t(`errors.${state.error}` as "errors.unknown")}
        </p>
      )}

      {state && "summary" in state && (
        <section className="flex flex-col gap-3" data-testid="import-result">
          <h2 className="font-semibold">
            {state.dryRun ? t("import.resultPreview") : t("import.resultApplied")}
          </h2>
          {!state.ok && (
            <p role="alert" className="text-sm text-red-700">
              {t("import.failed")}
            </p>
          )}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("import.entity")}</TableHead>
                <TableHead>{t("import.created")}</TableHead>
                <TableHead>{t("import.updated")}</TableHead>
                <TableHead>{t("import.unchanged")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {IMPORT_ENTITIES.map((e) => (
                <TableRow key={e}>
                  <TableCell>{t(`import.entities.${e}`)}</TableCell>
                  <TableCell>{state.summary[e].created}</TableCell>
                  <TableCell>{state.summary[e].updated}</TableCell>
                  <TableCell>{state.summary[e].unchanged}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {state.issues.length > 0 && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("import.entity")}</TableHead>
                  <TableHead>{t("import.row")}</TableHead>
                  <TableHead>{t("import.field")}</TableHead>
                  <TableHead>{t("import.message")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {state.issues.map((i, idx) => (
                  <TableRow key={idx}>
                    <TableCell>{t(`import.entities.${i.entity}`)}</TableCell>
                    <TableCell>{i.row}</TableCell>
                    <TableCell>
                      <code>{i.field ?? ""}</code>
                    </TableCell>
                    <TableCell>{i.message}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </section>
      )}
    </div>
  );
}
