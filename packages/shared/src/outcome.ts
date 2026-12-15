import { z } from "zod";

/**
 * Bir kuralın/bulgunun uyum sonucu.
 * Sıralama "iyiden kötüye"dir; genel durum en kötü bulgudan türetilir (Faz 2).
 */
export const OUTCOMES = ["compliant", "conditional", "risky", "non_compliant"] as const;

export const outcomeSchema = z.enum(OUTCOMES);
export type Outcome = z.infer<typeof outcomeSchema>;

/** Daha büyük değer = daha kötü sonuç. */
export const OUTCOME_SEVERITY: Readonly<Record<Outcome, number>> = {
  compliant: 0,
  conditional: 1,
  risky: 2,
  non_compliant: 3,
};

/**
 * Bir kontrolün genel durumu: kural sonuçlarına ek olarak
 * `not_evaluated` = hiçbir kural eşleşmedi ("Değerlendirilemedi / kapsam dışı").
 * Ürün kararı (2026-12-15): eşleşme yoksa asla "Uygun" denmez.
 */
export const OVERALL_STATUSES = [...OUTCOMES, "not_evaluated"] as const;
export const overallStatusSchema = z.enum(OVERALL_STATUSES);
export type OverallStatus = z.infer<typeof overallStatusSchema>;
