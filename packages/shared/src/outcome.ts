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
