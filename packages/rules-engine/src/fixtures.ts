import type { Condition, Outcome } from "@uyumkontrol/shared";
import type {
  ArticleRef,
  EngineInput,
  OperationInput,
  OrgProfileInput,
  RuleSnapshot,
} from "./types";

/** Test fikstürleri. Mevzuat içeriği PLACEHOLDER'dır. */

export const operation: OperationInput = {
  id: "op-fw-mgmt",
  code: "FW_MGMT_ACCESS",
  name: "Yönetim erişimi açma",
  parameters: [
    {
      key: "interface_zone",
      type: "enum",
      required: true,
      options: ["internal", "dmz", "wan"].map((v) => ({ value: v, label: v })),
    },
    {
      key: "mgmt_protocols",
      type: "multi_enum",
      required: true,
      options: ["https", "ssh", "http", "telnet"].map((v) => ({ value: v, label: v })),
    },
    { key: "restricted_source", type: "bool", required: true, options: [] },
    { key: "session_timeout", type: "number", required: false, options: [] },
    { key: "note", type: "text", required: false, options: [] },
  ],
};

export const org = (o: Partial<OrgProfileInput> = {}): OrgProfileInput => ({
  sector: "finans",
  isCriticalInfrastructure: false,
  processesPersonalData: true,
  regulations: ["BIG", "KVKK", "5651"],
  ...o,
});

export const article = (regulationCode: string, n = 1): ArticleRef => ({
  id: `art-${regulationCode}-${n}`,
  regulationCode,
  regulationName: `${regulationCode} PLACEHOLDER`,
  number: `PLACEHOLDER-${n}`,
  sortOrder: n,
  title: "PLACEHOLDER",
  sourceUrl: null,
});

let seq = 0;
export function rule(
  ruleKey: string,
  conditions: Condition,
  outcome: Outcome,
  o: Partial<RuleSnapshot> = {},
): RuleSnapshot {
  seq += 1;
  return {
    id: `rule-${ruleKey}-v${o.version ?? 1}`,
    ruleKey,
    version: 1,
    operationId: operation.id,
    conditions,
    outcome,
    priority: 0,
    mustDo: [`PLACEHOLDER do ${seq}`],
    mustNotDo: [],
    evidenceRequired: [],
    control: {
      id: `ctl-${ruleKey}`,
      code: `CTL-${ruleKey}`,
      title: "PLACEHOLDER",
      category: "Erişim",
    },
    articles: [article("BIG")],
    ...o,
  };
}

export const validParams = {
  interface_zone: "wan",
  mgmt_protocols: ["https", "ssh"],
  restricted_source: true,
};

export const input = (o: Partial<EngineInput> = {}): EngineInput => ({
  orgProfile: org(),
  operation,
  params: validParams,
  rules: [],
  contentUpdatedAt: "2026-12-15T00:00:00.000Z",
  ...o,
});
