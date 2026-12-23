"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { ActionState } from "@/server/action";

type Action = (state: ActionState, formData: FormData) => Promise<ActionState>;

/** Son kullanıcı aksiyon formu (Check.errors mesajlarıyla). */
export function CheckActionForm({
  action,
  submitLabel,
  children,
  className,
  variant = "default",
  size = "default",
  testId,
  confirmMessage,
  resetOnSuccess,
}: {
  action: Action;
  submitLabel: ReactNode;
  children?: ReactNode;
  className?: string;
  variant?: "default" | "outline" | "secondary" | "destructive";
  size?: "default" | "sm" | "lg";
  testId?: string;
  confirmMessage?: string;
  resetOnSuccess?: boolean;
}) {
  const t = useTranslations("Check");
  const [state, formAction, pending] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);
  const detail = (d: string) => {
    const [path, msg] = d.split(": ");
    const label = (k: string | undefined) =>
      k && t.has(`fieldErrors.${k}` as "fieldErrors.text")
        ? t(`fieldErrors.${k}` as "fieldErrors.text")
        : k;
    return msg ? `${label(path)}: ${label(msg)}` : label(d);
  };
  return (
    <form
      ref={ref}
      action={formAction}
      className={className ?? "flex flex-col gap-3"}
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
          <p>
            {t.has(`errors.${state.error}` as "errors.unknown")
              ? t(`errors.${state.error}` as "errors.unknown")
              : t("errors.unknown")}
          </p>
          {state.details && (
            <ul className="mt-1 list-disc pl-5">
              {state.details.map((d) => (
                <li key={d}>{detail(d)}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div>
        <Button type="submit" disabled={pending} variant={variant} size={size}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
