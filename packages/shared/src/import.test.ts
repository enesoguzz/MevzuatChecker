import { describe, expect, it } from "vitest";
import { csvRowsToBundle, validateImportBundle } from "./import";

describe("validateImportBundle", () => {
  it("accepts an empty bundle", () => {
    expect(validateImportBundle({}).ok).toBe(true);
  });

  it("normalises optional fields and defaults", () => {
    const r = validateImportBundle({
      regulations: [{ code: "KVKK", name: "PLACEHOLDER", issuer: "PLACEHOLDER", version: "" }],
      rules: [
        {
          ruleKey: "R-1",
          operationCode: "OP",
          controlCode: "C",
          conditions: { all: [] },
          outcome: "risky",
        },
      ],
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.bundle.regulations[0]?.version).toBeNull();
    expect(r.bundle.rules[0]).toMatchObject({ mustDo: [], priority: 0 });
  });

  it("reports schema issues with entity and 1-based row", () => {
    const r = validateImportBundle({
      controls: [
        { code: "C1", title: "t", description: "d", category: "c" },
        { code: "bad code", title: "t", description: "d", category: "c" },
      ],
    });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.issues[0]).toMatchObject({ entity: "controls", row: 2, field: "code" });
  });

  it("rejects unknown top-level keys", () => {
    expect(validateImportBundle({ things: [] }).ok).toBe(false);
  });

  it("detects duplicate natural keys", () => {
    const r = validateImportBundle({
      deviceTypes: [
        { code: "SWITCH", name: "Switch" },
        { code: "SWITCH", name: "Switch 2" },
      ],
    });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.issues[0]).toMatchObject({ entity: "deviceTypes", row: 2 });
  });
});

describe("csvRowsToBundle", () => {
  it("converts parameter rows (options, booleans, numbers)", () => {
    const { bundle, issues } = csvRowsToBundle("parameters", [
      {
        operationCode: "SW_PORT",
        key: "port_mode",
        label: "Port modu",
        type: "enum",
        options: "access:Access|trunk:Trunk",
        required: "evet",
        order: "2",
        helpText: "",
      },
    ]);
    expect(issues).toEqual([]);
    const r = validateImportBundle(bundle);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.bundle.parameters[0]).toMatchObject({
      key: "port_mode",
      required: true,
      order: 2,
      options: [
        { value: "access", label: "Access" },
        { value: "trunk", label: "Trunk" },
      ],
    });
  });

  it("parses rule conditions JSON and list columns", () => {
    const { bundle, issues } = csvRowsToBundle("rules", [
      {
        ruleKey: "R-1",
        operationCode: "OP",
        controlCode: "C",
        conditions: '{"field":"params.source","op":"eq","value":"wan"}',
        outcome: "risky",
        mustDo: "a | b",
        mustNotDo: "",
        evidenceRequired: "c",
        priority: "",
        rationale: "",
      },
    ]);
    expect(issues).toEqual([]);
    const r = validateImportBundle(bundle);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.bundle.rules[0]).toMatchObject({ mustDo: ["a", "b"], evidenceRequired: ["c"] });
  });

  it("reports invalid JSON in conditions", () => {
    const { issues } = csvRowsToBundle("rules", [{ ruleKey: "R", conditions: "{nope" }]);
    expect(issues).toEqual([
      { entity: "rules", row: 1, field: "conditions", message: "Geçersiz JSON" },
    ]);
  });
});
