import type { Condition } from "@uyumkontrol/shared";
import { describe, expect, it } from "vitest";
import { evaluateCondition, type EvaluationContext } from "./evaluate-condition";
import { org } from "./fixtures";

const ctx: EvaluationContext = {
  params: { zone: "wan", protocols: ["http", "ssh"], restricted: false, timeout: 30, note: "x" },
  org: org({ isCriticalInfrastructure: true, regulations: ["BIG", "5651"] }),
};
const ev = (c: Condition, c2 = ctx) => evaluateCondition(c, c2);

describe("evaluateCondition — comparisons", () => {
  it("eq / neq on enum", () => {
    expect(ev({ field: "params.zone", op: "eq", value: "wan" })).toBe(true);
    expect(ev({ field: "params.zone", op: "eq", value: "dmz" })).toBe(false);
    expect(ev({ field: "params.zone", op: "neq", value: "dmz" })).toBe(true);
  });

  it("eq on bool is strict (no string coercion)", () => {
    expect(ev({ field: "params.restricted", op: "eq", value: false })).toBe(true);
    expect(ev({ field: "params.restricted", op: "eq", value: "false" })).toBe(false);
  });

  it("in / nin", () => {
    expect(ev({ field: "params.zone", op: "in", value: ["dmz", "wan"] })).toBe(true);
    expect(ev({ field: "params.zone", op: "nin", value: ["dmz", "wan"] })).toBe(false);
    expect(ev({ field: "params.zone", op: "nin", value: ["internal"] })).toBe(true);
  });

  it("contains / not_contains on multi-select", () => {
    expect(ev({ field: "params.protocols", op: "contains", value: "http" })).toBe(true);
    expect(ev({ field: "params.protocols", op: "contains", value: "telnet" })).toBe(false);
    expect(ev({ field: "params.protocols", op: "not_contains", value: "telnet" })).toBe(true);
  });

  it("contains_any / contains_all / contains_none", () => {
    expect(ev({ field: "params.protocols", op: "contains_any", value: ["telnet", "http"] })).toBe(
      true,
    );
    expect(ev({ field: "params.protocols", op: "contains_all", value: ["http", "ssh"] })).toBe(
      true,
    );
    expect(ev({ field: "params.protocols", op: "contains_all", value: ["http", "https"] })).toBe(
      false,
    );
    expect(ev({ field: "params.protocols", op: "contains_none", value: ["telnet"] })).toBe(true);
    expect(ev({ field: "params.protocols", op: "contains_none", value: ["ssh"] })).toBe(false);
  });

  it("numeric comparisons including boundaries", () => {
    expect(ev({ field: "params.timeout", op: "gt", value: 30 })).toBe(false);
    expect(ev({ field: "params.timeout", op: "gte", value: 30 })).toBe(true);
    expect(ev({ field: "params.timeout", op: "lt", value: 31 })).toBe(true);
    expect(ev({ field: "params.timeout", op: "lte", value: 29 })).toBe(false);
  });

  it("exists / not_exists", () => {
    expect(ev({ field: "params.timeout", op: "exists" })).toBe(true);
    expect(ev({ field: "params.missing", op: "exists" })).toBe(false);
    expect(ev({ field: "params.missing", op: "not_exists" })).toBe(true);
  });

  it("a missing value never satisfies a comparison (not even neq / nin / not_contains)", () => {
    for (const c of [
      { field: "params.missing", op: "eq", value: "x" },
      { field: "params.missing", op: "neq", value: "x" },
      { field: "params.missing", op: "nin", value: ["x"] },
      { field: "params.missing", op: "not_contains", value: "x" },
      { field: "params.missing", op: "contains_none", value: ["x"] },
      { field: "params.missing", op: "lt", value: 100 },
    ] as Condition[]) {
      expect(ev(c)).toBe(false);
    }
  });

  it("type mismatches are false instead of coerced", () => {
    expect(ev({ field: "params.protocols", op: "eq", value: "http" })).toBe(false);
    expect(ev({ field: "params.zone", op: "contains", value: "w" })).toBe(false);
    expect(ev({ field: "params.note", op: "gt", value: 0 })).toBe(false);
  });

  it("reads organisation profile fields", () => {
    expect(ev({ field: "org.isCriticalInfrastructure", op: "eq", value: true })).toBe(true);
    expect(ev({ field: "org.regulations", op: "contains", value: "5651" })).toBe(true);
    expect(ev({ field: "org.regulations", op: "contains", value: "KVKK" })).toBe(false);
    expect(ev({ field: "org.sector", op: "in", value: ["finans", "enerji"] })).toBe(true);
  });

  it("does not resolve prototype properties as fields", () => {
    expect(ev({ field: "params.constructor", op: "exists" })).toBe(false);
    expect(ev({ field: "org.toString", op: "exists" })).toBe(false);
  });
});

describe("evaluateCondition — combinators", () => {
  const wan: Condition = { field: "params.zone", op: "eq", value: "wan" };
  const telnet: Condition = { field: "params.protocols", op: "contains", value: "telnet" };

  it("empty all is true (unconditional rule)", () => {
    expect(ev({ all: [] })).toBe(true);
  });

  it("all requires every branch", () => {
    expect(ev({ all: [wan, telnet] })).toBe(false);
    expect(ev({ all: [wan, { not: telnet }] })).toBe(true);
  });

  it("any requires at least one branch", () => {
    expect(ev({ any: [telnet, wan] })).toBe(true);
    expect(ev({ any: [telnet, { not: wan }] })).toBe(false);
  });

  it("not negates, including a missing-value comparison", () => {
    expect(ev({ not: wan })).toBe(false);
    expect(ev({ not: { field: "params.missing", op: "eq", value: "x" } })).toBe(true);
  });

  it("supports deep nesting", () => {
    const c: Condition = {
      all: [
        wan,
        {
          any: [
            { field: "params.restricted", op: "eq", value: true },
            {
              all: [
                { field: "org.isCriticalInfrastructure", op: "eq", value: true },
                { not: telnet },
              ],
            },
          ],
        },
      ],
    };
    expect(ev(c)).toBe(true);
    expect(ev(c, { ...ctx, org: org({ isCriticalInfrastructure: false }) })).toBe(false);
  });
});
