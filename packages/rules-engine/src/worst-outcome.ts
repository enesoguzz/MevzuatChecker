import { OUTCOME_SEVERITY, type Outcome } from "@uyumkontrol/shared";

/**
 * Verilen sonuçlardan en kötüsünü döndürür. Boş liste için `undefined` döner;
 * "hiç kural eşleşmedi" durumunun nasıl gösterileceği Faz 2'de kararlaştırılacak.
 *
 * Saf ve deterministik: aynı girdi her zaman aynı çıktıyı verir.
 */
export function worstOutcome(outcomes: readonly Outcome[]): Outcome | undefined {
  let worst: Outcome | undefined;
  for (const outcome of outcomes) {
    if (worst === undefined || OUTCOME_SEVERITY[outcome] > OUTCOME_SEVERITY[worst]) {
      worst = outcome;
    }
  }
  return worst;
}
