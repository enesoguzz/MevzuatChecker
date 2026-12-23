"use client";

import { useTranslations } from "next-intl";
import { useActionState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { ActionState } from "@/server/action";

type Action = (state: ActionState, formData: FormData) => Promise<ActionState>;

/** Sunucu aksiyonu formu: hata/başarı mesajını gösterir. */
export function ActionForm({
  action,
  submitLabel,
  children,
  className,
  variant = "default",
  testId,
  confirmMessage,
}: {
  action: Action;
  submitLabel: string;
  children?: ReactNode;
  className?: string;
  variant?: "default" | "outline" | "secondary" | "destructive";
  testId?: string;
  /** Verilirse gönderimden önce tarayıcı onayı istenir (geri alınamayan işlemler için). */
  confirmMessage?: string;
}) {
  const t = useTranslations("Admin");
  const [state, formAction, pending] = useActionState(action, null);
  const fieldLabel = (path: string) => {
    if (path.startsWith("parameters.")) {
      return t("fields.parameter", { key: path.slice("parameters.".length) });
    }
    const key = `fields.${path}` as "fields.name";
    return t.has(key) ? t(key) : path;
  };

  return (
    <form
      action={formAction}
      className={className ?? "flex flex-col gap-4"}
      data-testid={testId}
      onSubmit={(e) => {
        if (confirmMessage && !window.confirm(confirmMessage)) e.preventDefault();
      }}
    >
      {children}
      {state?.error && (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-900"
        >
          <p>{t(`errors.${state.error}` as "errors.unknown")}</p>
          {state.fieldErrors && (
            <ul className="mt-1 list-disc pl-5">
              {Object.entries(state.fieldErrors).map(([k, v]) => (
                <li key={k}>
                  <code>{k}</code>: {v.join(", ")}
                </li>
              ))}
            </ul>
          )}
          {state.details && (
            <ul className="mt-1 list-disc pl-5">
              {state.details.map((d) => (
                <li key={d}>{state.error === "placeholder_content" ? fieldLabel(d) : d}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {state?.ok && (
        <p role="status" className="text-sm text-emerald-700">
          {t("common.saved")}
        </p>
      )}
      <div>
        <Button type="submit" disabled={pending} variant={variant}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
