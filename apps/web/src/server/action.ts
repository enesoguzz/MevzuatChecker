import "server-only";
import { ContentError } from "@uyumkontrol/content";
import { unstable_rethrow } from "next/navigation";
import { ZodError } from "zod";

/** Sunucu aksiyonlarının forma döndürdüğü durum. `error` bir i18n anahtarıdır (Admin.errors.*). */
export type ActionState = {
  ok?: boolean;
  error?: string;
  details?: string[];
  fieldErrors?: Record<string, string[]>;
} | null;

export class FormInputError extends Error {
  constructor(readonly key: string) {
    super(key);
  }
}

/** Aksiyonu çalıştırır, beklenen hataları forma uygun duruma çevirir (redirect vb. Next hatalarını geçirir). */
export async function runAction(fn: () => Promise<void>): Promise<ActionState> {
  try {
    await fn();
    return { ok: true };
  } catch (e) {
    unstable_rethrow(e);
    if (e instanceof ContentError) {
      // PLACEHOLDER hatasında yalnızca alan adları döner; form bunları etikete çevirir.
      if (e.code === "placeholder_content" && Array.isArray(e.details)) {
        return { error: e.code, details: (e.details as { path: string }[]).map((d) => d.path) };
      }
      const details = Array.isArray(e.details)
        ? (e.details as { path?: string; message?: string }[]).map((d) =>
            d.path ? `${d.path}: ${d.message}` : String(d.message),
          )
        : undefined;
      return { error: e.code, details };
    }
    if (e instanceof ZodError) {
      const fieldErrors: Record<string, string[]> = {};
      for (const issue of e.issues) {
        const k = issue.path.join(".") || "_";
        (fieldErrors[k] ??= []).push(issue.message);
      }
      return { error: "validation", fieldErrors };
    }
    if (e instanceof FormInputError) return { error: e.key };
    console.error(e);
    return { error: "unknown" };
  }
}

// ─── FormData yardımcıları ───

export const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
export const optStr = (fd: FormData, k: string) => str(fd, k) || null;
export const lines = (fd: FormData, k: string) =>
  str(fd, k)
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
export const int = (fd: FormData, k: string, fallback = 0) => {
  const v = str(fd, k);
  return v === "" ? fallback : Number(v);
};
export const bool = (fd: FormData, k: string) => fd.get(k) === "on" || fd.get(k) === "true";
export function json(fd: FormData, k: string): unknown {
  try {
    return JSON.parse(str(fd, k) || "null");
  } catch {
    throw new FormInputError("invalid_json");
  }
}
