import { describe, expect, it } from "vitest";
import { conditionFields, validateCondition } from "./conditions";
import type { ParameterDefinition } from "./parameters";

const params: Pick<ParameterDefinition, "key" | "type" | "options">[] = [
  {
    key: "source",
    type: "enum",
    options: [
      { value: "internal", label: "İç ağ" },
      { value: "wan", label: "WAN" },
    ],
  },
  {
    key: "mgmt_protocols",
    type: "multi_enum",
    options: ["https", "ssh", "http", "telnet"].map((v) => ({ value: v, label: v })),
  },
  { key: "port_count", type: "number", options: [] },
  { key: "logging_enabled", type: "bool", options: [] },
];

describe("validateCondition", () => {
  it("accepts a valid nested condition", () => {
    const r = validateCondition(
      {
        all: [
          { field: "params.source", op: "eq", value: "wan" },
          {
            any: [
              { field: "params.mgmt_protocols", op: "contains_any", value: ["http", "telnet"] },
            ],
          },
          { not: { field: "org.isCriticalInfrastructure", op: "eq", value: true } },
          { field: "params.port_count", op: "gt", value: 4 },
        ],
      },
      params,
    );
    expect(r.ok).toBe(true);
  });

  it("accepts the unconditional rule", () => {
    expect(validateCondition({ all: [] }, params).ok).toBe(true);
  });

  it("rejects malformed structure", () => {
    expect(validateCondition({ field: "source", op: "eq", value: "wan" }, params).ok).toBe(false);
    expect(validateCondition({ all: [], extra: 1 }, params).ok).toBe(false);
    expect(validateCondition({ any: [] }, params).ok).toBe(false);
    expect(validateCondition({ field: "params.source", op: "like", value: "w" }, params).ok).toBe(
      false,
    );
  });

  it("rejects unknown parameters and org fields", () => {
    const r = validateCondition(
      {
        all: [
          { field: "params.unknown", op: "exists" },
          { field: "org.revenue", op: "gt", value: 1 },
        ],
      },
      params,
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues).toHaveLength(2);
  });

  it("rejects operators that do not fit the field type", () => {
    const r = validateCondition({ field: "params.mgmt_protocols", op: "eq", value: "ssh" }, params);
    expect(r.ok).toBe(false);
  });

  it("rejects values outside the enum options or of the wrong type", () => {
    expect(validateCondition({ field: "params.source", op: "eq", value: "dmz" }, params).ok).toBe(
      false,
    );
    expect(
      validateCondition({ field: "params.logging_enabled", op: "eq", value: "yes" }, params).ok,
    ).toBe(false);
  });

  it("lists referenced fields", () => {
    const r = validateCondition(
      {
        any: [
          { field: "params.source", op: "eq", value: "wan" },
          { field: "org.processesPersonalData", op: "eq", value: true },
          { field: "params.source", op: "neq", value: "internal" },
        ],
      },
      params,
    );
    if (!r.ok) throw new Error("expected valid");
    expect(conditionFields(r.condition)).toEqual(["org.processesPersonalData", "params.source"]);
  });
});
