import { describe, expect, it } from "vitest";
import { evaluate } from "./engine";
import { input, rule } from "./fixtures";
import type { EngineResult, PartialInput, RawParams } from "./types";

const insecure = rule(
  "R-INSECURE",
  { field: "params.mgmt_protocols", op: "contains_any", value: ["http", "telnet"] },
  "non_compliant",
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
);
const https = rule(
  "R-HTTPS",
  { field: "params.mgmt_protocols", op: "contains", value: "https" },
  "compliant",
);

function run(params: RawParams, partial: Partial<PartialInput>): EngineResult {
  const out = evaluate(
    input({
      params,
      rules: [insecure, wanOpen, https],
      partial: { uncertain: {}, notApplicable: [], ...partial },
    }),
  );
  if (!out.ok) throw new Error(JSON.stringify(out));
  return out.result;
}

describe("partial evaluation", () => {
  it("reports a definite violation even when other protocols are unknown", () => {
    const r = run(
      { interface_zone: "internal", mgmt_protocols: ["http"], restricted_source: true },
      { uncertain: { mgmt_protocols: ["telnet"] } },
    );
    expect(r.overallStatus).toBe("non_compliant");
    expect(r.findings.map((f) => f.ruleKey)).toEqual(["R-INSECURE"]);
    expect(r.undetermined).toEqual([]);
  });

  it("never reports compliant while a worse rule is undetermined", () => {
    const r = run(
      { interface_zone: "internal", mgmt_protocols: ["https"], restricted_source: true },
      { uncertain: { mgmt_protocols: ["telnet"] } },
    );
    expect(r.findings.map((f) => f.ruleKey)).toEqual(["R-HTTPS"]);
    expect(r.undetermined?.map((u) => u.ruleKey)).toEqual(["R-INSECURE"]);
    expect(r.overallStatus).toBe("not_evaluated");
  });

  it("resolves a conjunction to false when one side is definitely false", () => {
    const r = run(
      { mgmt_protocols: ["https"], restricted_source: true },
      { uncertain: { interface_zone: true } },
    );
    expect(r.undetermined).toEqual([]);
    expect(r.overallStatus).toBe("compliant");
  });

  it("leaves the rule undetermined when the deciding value is unknown", () => {
    const r = run(
      { mgmt_protocols: ["https"], restricted_source: false },
      { uncertain: { interface_zone: true } },
    );
    expect(r.undetermined?.map((u) => u.ruleKey)).toEqual(["R-WAN-OPEN"]);
  });

  it("does not require parameters that do not apply and treats them as absent", () => {
    const r = run(
      { mgmt_protocols: ["https"], restricted_source: false },
      { notApplicable: ["interface_zone"] },
    );
    expect(r.overallStatus).toBe("compliant");
    expect(r.undetermined).toEqual([]);
  });

  it("still rejects missing required parameters that are not declared", () => {
    const out = evaluate(
      input({
        params: { mgmt_protocols: ["https"] },
        partial: { uncertain: { interface_zone: true }, notApplicable: [] },
      }),
    );
    expect(out).toMatchObject({ ok: false, paramErrors: [{ key: "restricted_source" }] });
  });

  it("omits the undetermined list in a full evaluation", () => {
    const out = evaluate(input({ rules: [https] }));
    expect(out.ok && "undetermined" in out.result).toBe(false);
  });
});
