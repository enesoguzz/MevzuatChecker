import type { ScanTarget, StoredScanResult } from "@uyumkontrol/content";
import type { Finding } from "@uyumkontrol/rules-engine";
import { OUTCOME_RANK } from "@/components/check/outcome";

export interface FindingGroup {
  finding: Finding;
  targets: ScanTarget[];
}

/** Aynı kurala takılan hedefler (ör. 40 port) tek bulguda toplanır; en kötü sonuç üstte. */
function groupFindings(stored: StoredScanResult): FindingGroup[] {
  const map = new Map<string, FindingGroup>();
  for (const target of stored.targets) {
    for (const id of target.findings) {
      const g = map.get(id);
      if (g) g.targets.push(target);
      else map.set(id, { finding: stored.rules[id]!, targets: [target] });
    }
  }
  return [...map.values()].sort(
    (a, b) =>
      OUTCOME_RANK[b.finding.outcome] - OUTCOME_RANK[a.finding.outcome] ||
      b.finding.priority - a.finding.priority ||
      (a.finding.ruleKey < b.finding.ruleKey ? -1 : 1),
  );
}

/** Sonuç ekranı ve PDF raporu aynı gruplamayı kullanır; ikisi farklı şey söyleyemez. */
export function summarizeScan(stored: StoredScanResult) {
  const groups = groupFindings(stored);
  const skipped = new Map<string, StoredScanResult["skipped"]>();
  for (const s of stored.skipped) skipped.set(s.reason, [...(skipped.get(s.reason) ?? []), s]);
  return {
    problems: groups.filter((g) => g.finding.outcome !== "compliant"),
    compliant: groups.filter((g) => g.finding.outcome === "compliant"),
    undetermined: stored.targets.filter((x) => x.undetermined.length > 0),
    unmatched: stored.targets.filter((x) => x.findings.length === 0 && x.undetermined.length === 0),
    skipped,
  };
}
