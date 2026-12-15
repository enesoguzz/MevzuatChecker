import { describe, expect, it } from "vitest";
import { parseTrialOrg, parseTrialParams } from "./rule-trial";

describe("rule trial query parsing", () => {
  const defs = [
    { key: "source", type: "enum" as const },
    { key: "services", type: "multi_enum" as const },
    { key: "mfa", type: "bool" as const },
    { key: "port", type: "number" as const },
    { key: "note", type: "text" as const },
  ];

  it("converts values by parameter type and drops empties", () => {
    expect(
      parseTrialParams(defs, {
        p_source: "wan",
        p_services: ["ssh", " https "],
        p_mfa: "false",
        p_port: "443",
        p_note: "  ",
        p_unknown: "x",
      }),
    ).toEqual({ source: "wan", services: ["ssh", "https"], mfa: false, port: 443 });
  });

  it("keeps invalid values so the engine reports them", () => {
    expect(parseTrialParams(defs, { p_mfa: "maybe", p_port: "abc" })).toEqual({
      mfa: "maybe",
      port: "abc",
    });
  });

  it("builds a sorted, unique org profile", () => {
    expect(
      parseTrialOrg({ sector: " enerji ", critical: "on", reg: ["KVKK", "BIG", "KVKK"] }),
    ).toEqual({
      sector: "enerji",
      isCriticalInfrastructure: true,
      processesPersonalData: false,
      regulations: ["BIG", "KVKK"],
    });
    expect(parseTrialOrg({})).toMatchObject({ sector: null, regulations: [] });
  });
});
