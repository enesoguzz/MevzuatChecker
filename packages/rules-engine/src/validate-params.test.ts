import { describe, expect, it } from "vitest";
import { operation, validParams } from "./fixtures";
import { validateParams } from "./validate-params";

describe("validateParams", () => {
  it("accepts valid input and normalises multi-select (unique + sorted)", () => {
    const r = validateParams(operation, {
      ...validParams,
      mgmt_protocols: ["ssh", "https", "ssh"],
      note: "  bakım  ",
    });
    expect(r).toEqual({
      ok: true,
      params: {
        interface_zone: "wan",
        mgmt_protocols: ["https", "ssh"],
        restricted_source: true,
        note: "bakım",
      },
    });
  });

  it("drops empty optional parameters", () => {
    const r = validateParams(operation, { ...validParams, session_timeout: null, note: "" });
    expect(r.ok && Object.keys(r.params)).toEqual([
      "interface_zone",
      "mgmt_protocols",
      "restricted_source",
    ]);
  });

  it("accepts an empty selection for a required multi-select", () => {
    expect(validateParams(operation, { ...validParams, mgmt_protocols: [] }).ok).toBe(true);
  });

  it("reports missing required parameters", () => {
    const r = validateParams(operation, { interface_zone: "wan" });
    expect(r.ok ? [] : r.errors).toEqual([
      { key: "mgmt_protocols", code: "required" },
      { key: "restricted_source", code: "required" },
    ]);
  });

  it("reports values outside the option list", () => {
    const r = validateParams(operation, {
      ...validParams,
      interface_zone: "mars",
      mgmt_protocols: ["ftp"],
    });
    expect(r.ok ? [] : r.errors).toEqual([
      { key: "interface_zone", code: "invalid_option" },
      { key: "mgmt_protocols", code: "invalid_option" },
    ]);
  });

  it("reports wrong types without coercion", () => {
    const r = validateParams(operation, {
      ...validParams,
      restricted_source: "true",
      session_timeout: "30",
      mgmt_protocols: "ssh",
    } as never);
    expect(r.ok ? [] : r.errors.map((e) => e.code)).toEqual([
      "invalid_type",
      "invalid_type",
      "invalid_type",
    ]);
  });

  it("rejects non-finite numbers", () => {
    expect(validateParams(operation, { ...validParams, session_timeout: Number.NaN }).ok).toBe(
      false,
    );
  });

  it("rejects unknown parameters", () => {
    const r = validateParams(operation, { ...validParams, foo: "bar" });
    expect(r.ok ? [] : r.errors).toEqual([{ key: "foo", code: "unknown_parameter" }]);
  });
});
