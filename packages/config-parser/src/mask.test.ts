import { describe, expect, it } from "vitest";
import { MASK, maskConfig, parseConfig } from "./index";
import { CISCO_SAMPLE } from "./samples/cisco";
import { FORTIOS_SAMPLE } from "./samples/fortios";

describe.each([
  ["cisco_ios", CISCO_SAMPLE],
  ["fortios", FORTIOS_SAMPLE],
] as const)("maskConfig (%s)", (vendor, sample) => {
  const masked = maskConfig(sample, vendor);

  it("removes every secret in the sample", () => {
    expect(sample).toContain("GIZLI");
    expect(masked.split("\n").filter((l) => l.includes("GIZLI"))).toEqual([]);
  });

  it("keeps line numbers", () => {
    expect(masked.split("\n")).toHaveLength(sample.split("\n").length);
  });

  it("does not change what the parser reads", () => {
    const strip = (t: string) => {
      const p = parseConfig(t, vendor);
      return { ...p, facts: p.facts.map((f) => ({ ...f, target: { ...f.target, detail: null } })) };
    };
    expect(strip(masked)).toEqual(strip(sample));
  });

  it("is idempotent", () => {
    expect(maskConfig(masked, vendor)).toBe(masked);
  });

  it("keeps IP addresses and user names visible", () => {
    expect(masked).toContain("192.0.2.40");
    expect(masked).toContain("yedek");
  });
});

describe("maskConfig details", () => {
  const cisco = (l: string) => maskConfig(l, "cisco_ios");
  it.each([
    ["snmp-server community abc RO 10", `snmp-server community ${MASK} RO 10`],
    ["snmp-server host 192.0.2.1 public", `snmp-server host 192.0.2.1 ${MASK}`],
    [
      "snmp-server host 192.0.2.1 version 3 priv kullanici",
      `snmp-server host 192.0.2.1 version 3 priv ${MASK}`,
    ],
    ["service password-encryption", "service password-encryption"],
    [" switchport port-security", " switchport port-security"],
    [" neighbor 192.0.2.1 password 7 abc", ` neighbor 192.0.2.1 password ${MASK}`],
    ["crypto isakmp key abc address 192.0.2.1", `crypto isakmp key ${MASK}`],
    [" wpa-psk ascii 0 abc", ` wpa-psk ${MASK}`],
    [" description Şifre: abc", ` description Şifre: ${MASK}`],
  ])("%s", (line, expected) => {
    expect(cisco(line)).toBe(expected);
  });

  it("keeps quoting intact so that the masked FortiOS text still parses", () => {
    const text = [
      "config system automation-action",
      '    edit "a"',
      '        set script "login password: \\"ab\\\\cd\\" x http://u:p\\"q@h"',
      "    next",
      "end",
      "",
    ].join("\n");
    const masked = maskConfig(text, "fortios");
    expect(masked).not.toMatch(/ab|cd|u:p/);
    expect(() => parseConfig(masked, "fortios")).not.toThrow();
  });

  it("masks huge single-line input quickly", () => {
    const start = performance.now();
    maskConfig("a".repeat(2_000_000), "cisco_ios");
    maskConfig(`config a\nset b "${"a.".repeat(1_000_000)}"\nend\n`, "fortios");
    expect(performance.now() - start).toBeLessThan(3000);
  });
});
