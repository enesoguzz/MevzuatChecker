import { describe, expect, it } from "vitest";
import { compareFindings, evaluate, ENGINE_VERSION } from "./engine";
import { article, input, operation, org, rule, validParams } from "./fixtures";
import type { EngineInput, EngineResult } from "./types";

const ok = (i: EngineInput): EngineResult => {
  const r = evaluate(i);
  if (!r.ok) throw new Error(`expected ok, got ${r.error}`);
  return r.result;
};

const insecure = rule(
  "R-INSECURE",
  { field: "params.mgmt_protocols", op: "contains_any", value: ["http", "telnet"] },
  "non_compliant",
  { priority: 10, articles: [article("BIG"), article("KVKK")] },
);
const wanOpen = rule(
  "R-WAN-OPEN",
  {
    all: [
      { field: "params.interface_zone", op: "eq", value: "wan" },
      { field: "params.restricted_source", op: "eq", value: false },
    ],
  },
  "risky",
  { priority: 5 },
);
const wanRestricted = rule(
  "R-WAN-RESTRICTED",
  {
    all: [
      { field: "params.interface_zone", op: "eq", value: "wan" },
      { field: "params.restricted_source", op: "eq", value: true },
    ],
  },
  "conditional",
  { priority: 5 },
);
const ciOnly = rule(
  "R-CI",
  { field: "org.isCriticalInfrastructure", op: "eq", value: true },
  "conditional",
  { articles: [article("5651")] },
);
const always = rule("R-ALWAYS", { all: [] }, "compliant", { articles: [article("BIG", 2)] });
const all = [insecure, wanOpen, wanRestricted, ciOnly, always];

describe("evaluate — overall status", () => {
  it("returns not_evaluated when no rule exists for the operation", () => {
    expect(ok(input()).overallStatus).toBe("not_evaluated");
  });

  it("returns not_evaluated when no rule matches (never 'compliant' by default)", () => {
    const r = ok(input({ rules: [insecure, wanOpen] }));
    expect(r.findings).toEqual([]);
    expect(r.overallStatus).toBe("not_evaluated");
  });

  it("an unconditional compliant rule yields compliant", () => {
    expect(ok(input({ rules: [always] })).overallStatus).toBe("compliant");
  });

  it("the worst outcome wins: conditional + compliant → conditional", () => {
    expect(ok(input({ rules: all })).overallStatus).toBe("conditional");
  });

  it("the worst outcome wins: risky beats conditional", () => {
    const r = ok(input({ rules: all, params: { ...validParams, restricted_source: false } }));
    expect(r.overallStatus).toBe("risky");
  });

  it("the worst outcome wins: non_compliant beats everything", () => {
    const r = ok(
      input({
        rules: all,
        params: { ...validParams, restricted_source: false, mgmt_protocols: ["telnet"] },
      }),
    );
    expect(r.overallStatus).toBe("non_compliant");
    expect(r.findings.map((f) => f.ruleKey)).toEqual(["R-INSECURE", "R-WAN-OPEN", "R-ALWAYS"]);
  });

  it("lists every matching rule as a separate finding, even for the same control", () => {
    const a = rule("R-A", { all: [] }, "risky");
    const b = rule("R-B", { all: [] }, "conditional", { control: a.control });
    const r = ok(input({ rules: [a, b] }));
    expect(r.findings.map((f) => [f.ruleKey, f.control.code])).toEqual([
      ["R-A", "CTL-R-A"],
      ["R-B", "CTL-R-A"],
    ]);
  });
});

describe("evaluate — organisation profile", () => {
  it("evaluates org.* conditions", () => {
    expect(ok(input({ rules: [ciOnly] })).findings).toEqual([]);
    const r = ok(input({ rules: [ciOnly], orgProfile: org({ isCriticalInfrastructure: true }) }));
    expect(r.findings.map((f) => f.ruleKey)).toEqual(["R-CI"]);
  });

  it("the same operation gives different results for different profiles", () => {
    const rules = [ciOnly, always];
    const a = ok(input({ rules }));
    const b = ok(input({ rules, orgProfile: org({ isCriticalInfrastructure: true }) }));
    expect(a.overallStatus).toBe("compliant");
    expect(b.overallStatus).toBe("conditional");
  });
});

describe("evaluate — regulation filter", () => {
  it("keeps only articles of regulations the organisation is subject to", () => {
    const r = ok(
      input({
        rules: [insecure],
        params: { ...validParams, mgmt_protocols: ["http"] },
        orgProfile: org({ regulations: ["KVKK"] }),
      }),
    );
    expect(r.findings[0]?.articles.map((a) => a.regulationCode)).toEqual(["KVKK"]);
  });

  it("drops a matching rule with no applicable article and reports it as excluded", () => {
    const r = ok(
      input({
        rules: [ciOnly, always],
        orgProfile: org({ isCriticalInfrastructure: true, regulations: ["BIG"] }),
      }),
    );
    expect(r.findings.map((f) => f.ruleKey)).toEqual(["R-ALWAYS"]);
    expect(r.excluded).toEqual([
      { ruleKey: "R-CI", ruleVersion: 1, reason: "no_applicable_articles" },
    ]);
  });

  it("an organisation with no regulations gets not_evaluated", () => {
    const r = ok(input({ rules: all, orgProfile: org({ regulations: [] }) }));
    expect(r.overallStatus).toBe("not_evaluated");
    expect(r.findings).toEqual([]);
  });

  it("sorts articles by source order, not by the textual number", () => {
    const r = ok(
      input({
        rules: [
          rule("R-X", { all: [] }, "risky", {
            articles: [
              { ...article("BIG", 1), id: "m10", number: "10", sortOrder: 10 },
              { ...article("BIG", 1), id: "m2", number: "2", sortOrder: 2 },
            ],
          }),
        ],
      }),
    );
    expect(r.findings[0]?.articles.map((a) => a.id)).toEqual(["m2", "m10"]);
  });

  it("sorts articles by regulation code and number", () => {
    const r = ok(
      input({
        rules: [
          rule("R-X", { all: [] }, "risky", {
            articles: [article("KVKK", 2), article("BIG", 3), article("KVKK", 1)],
          }),
        ],
      }),
    );
    expect(r.findings[0]?.articles.map((a) => a.id)).toEqual([
      "art-BIG-3",
      "art-KVKK-1",
      "art-KVKK-2",
    ]);
  });
});

describe("evaluate — ordering and traceability", () => {
  it("orders findings by priority, then severity, then rule key", () => {
    const rules = [
      rule("R-C", { all: [] }, "risky", { priority: 1 }),
      rule("R-B", { all: [] }, "non_compliant", { priority: 1 }),
      rule("R-A", { all: [] }, "compliant", { priority: 9 }),
      rule("R-D", { all: [] }, "risky", { priority: 1 }),
    ];
    expect(ok(input({ rules })).findings.map((f) => f.ruleKey)).toEqual([
      "R-A",
      "R-B",
      "R-C",
      "R-D",
    ]);
  });

  it("priority does not change the overall status", () => {
    const low = rule("R-LOW", { all: [] }, "non_compliant", { priority: -5 });
    const high = rule("R-HIGH", { all: [] }, "compliant", { priority: 100 });
    expect(ok(input({ rules: [low, high] })).overallStatus).toBe("non_compliant");
  });

  it("records every evaluated rule version, matched or not, sorted by key", () => {
    const r = ok(input({ rules: [wanOpen, insecure, always] }));
    expect(r.ruleVersions).toEqual([
      { id: always.id, ruleKey: "R-ALWAYS", version: 1 },
      { id: insecure.id, ruleKey: "R-INSECURE", version: 1 },
      { id: wanOpen.id, ruleKey: "R-WAN-OPEN", version: 1 },
    ]);
  });

  it("carries rule key, version, control and lists into each finding", () => {
    const f = ok(input({ rules: [always] })).findings[0]!;
    expect(f).toMatchObject({
      ruleId: always.id,
      ruleKey: "R-ALWAYS",
      ruleVersion: 1,
      outcome: "compliant",
      control: always.control,
      mustDo: always.mustDo,
    });
  });

  it("includes engine version, normalised params and content date", () => {
    const r = ok(input({ params: { ...validParams, mgmt_protocols: ["ssh", "https"] } }));
    expect(r.engineVersion).toBe(ENGINE_VERSION);
    expect(r.params.mgmt_protocols).toEqual(["https", "ssh"]);
    expect(r.contentUpdatedAt).toBe("2026-12-15T00:00:00.000Z");
    expect(r.operation).toEqual({ id: operation.id, code: operation.code });
  });

  it("ignores rules belonging to other operations", () => {
    const other = rule("R-OTHER", { all: [] }, "non_compliant", { operationId: "op-other" });
    const r = ok(input({ rules: [other, always] }));
    expect(r.overallStatus).toBe("compliant");
    expect(r.ruleVersions.map((v) => v.ruleKey)).toEqual(["R-ALWAYS"]);
  });

  it("compareFindings is a total order", () => {
    const a = ok(
      input({
        rules: all,
        params: { ...validParams, restricted_source: false, mgmt_protocols: ["http"] },
      }),
    ).findings;
    for (const x of a)
      for (const y of a) {
        if (x !== y)
          expect(Math.sign(compareFindings(x, y))).toBe(-Math.sign(compareFindings(y, x)));
      }
  });
});

describe("evaluate — errors", () => {
  it("returns parameter errors instead of a result", () => {
    const r = evaluate(input({ rules: all, params: { interface_zone: "mars" } }));
    expect(r).toMatchObject({ ok: false, error: "invalid_params" });
    if (!r.ok) expect(r.paramErrors.map((e) => e.key)).toContain("interface_zone");
  });

  it("rejects a snapshot with two versions of the same rule", () => {
    const r = evaluate(input({ rules: [always, { ...always, id: "x", version: 2 }] }));
    expect(r).toMatchObject({ ok: false, error: "invalid_snapshot" });
  });
});

describe("evaluate — determinism", () => {
  const scenarios: EngineInput[] = [
    input({ rules: all }),
    input({
      rules: all,
      params: { ...validParams, restricted_source: false, mgmt_protocols: ["telnet", "http"] },
    }),
    input({
      rules: all,
      orgProfile: org({ isCriticalInfrastructure: true, regulations: ["5651", "BIG"] }),
    }),
    input({
      rules: all,
      params: { interface_zone: "internal", mgmt_protocols: [], restricted_source: true },
    }),
  ];

  it("same input → same output (100 runs, byte-identical JSON)", () => {
    for (const s of scenarios) {
      const first = JSON.stringify(evaluate(s));
      for (let i = 0; i < 100; i++) expect(JSON.stringify(evaluate(s))).toBe(first);
    }
  });

  it("output does not depend on rule, article or regulation order", () => {
    const rnd = mulberry32(42);
    const shuffle = <T>(xs: T[]) => [...xs].sort(() => rnd() - 0.5);
    for (const s of scenarios) {
      const expected = JSON.stringify(evaluate(s));
      for (let i = 0; i < 50; i++) {
        const shuffled: EngineInput = {
          ...s,
          orgProfile: { ...s.orgProfile, regulations: shuffle(s.orgProfile.regulations) },
          rules: shuffle(s.rules).map((r) => ({ ...r, articles: shuffle(r.articles) })),
          params: Object.fromEntries(shuffle(Object.entries(s.params))),
        };
        expect(JSON.stringify(evaluate(shuffled))).toBe(expected);
      }
    }
  });

  it("does not mutate its input", () => {
    const s = input({ rules: all });
    const before = JSON.stringify(s);
    evaluate(s);
    expect(JSON.stringify(s)).toBe(before);
  });
});

/** Tohumlu sözde rastgele üreteç (testlerin kendisi de deterministik olsun). */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
