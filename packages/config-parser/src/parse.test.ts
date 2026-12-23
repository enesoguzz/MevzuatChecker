import { describe, expect, it } from "vitest";
import {
  cleanAnswers,
  ConfigError,
  decodeConfig,
  detectVendor,
  parseConfig,
  resolveFact,
  type ConfigFact,
} from "./index";
import { CISCO_SAMPLE } from "./samples/cisco";
import { FORTIOS_SAMPLE } from "./samples/fortios";

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return e instanceof ConfigError ? e.code : e;
  }
  return null;
};
const bytes = (s: string) => new TextEncoder().encode(s);

describe("decodeConfig / detectVendor", () => {
  it("detects both vendors", () => {
    expect(detectVendor(CISCO_SAMPLE)).toBe("cisco_ios");
    expect(detectVendor(FORTIOS_SAMPLE)).toBe("fortios");
  });

  it("normalizes line endings and reads UTF-16", () => {
    expect(decodeConfig(bytes("a\r\nb\rc"))).toBe("a\nb\nc");
    expect(decodeConfig(new Uint8Array([0xff, 0xfe, 0x61, 0x00]))).toBe("a");
  });

  it("rejects what it cannot read", () => {
    expect(code(() => decodeConfig(bytes("")))).toBe("empty");
    expect(code(() => decodeConfig(new Uint8Array([0x61, 0, 0x62])))).toBe("binary");
    expect(code(() => detectVendor("#FGBK|3|FGT|"))).toBe("encrypted_backup");
    expect(code(() => detectVendor("feature nxapi\ninterface Ethernet1/1\n"))).toBe(
      "unsupported_platform",
    );
    expect(code(() => detectVendor("merhaba"))).toBe("unknown_vendor");
  });

  it("rejects truncated files instead of returning partial results", () => {
    const half = FORTIOS_SAMPLE.slice(0, FORTIOS_SAMPLE.indexOf("edit 3"));
    expect(code(() => parseConfig(half, "fortios"))).toBe("malformed");
    expect(code(() => parseConfig('config a\nset b "x\nend\n', "fortios"))).toBe("malformed");
    expect(code(() => parseConfig("banner motd ^C\nabc\n", "cisco_ios"))).toBe("malformed");
  });
});

describe("Cisco IOS", () => {
  const p = parseConfig(CISCO_SAMPLE, "cisco_ios");
  const lines = CISCO_SAMPLE.split("\n");
  const port = (n: string) => p.facts.find((f) => f.target.name === n)!;
  const gi = (n: number) => port(`GigabitEthernet1/0/${n}`);

  it("reads device info and ignores banner text", () => {
    expect(p).toMatchObject({ hostname: "SW-KAT1", osVersion: "17.9" });
    expect(port("GigabitEthernet9/9/9")).toBeUndefined();
  });

  it("reads an access port with 802.1X and port security", () => {
    expect(gi(1)).toMatchObject({
      operationCode: "SW_PORT_ENABLE",
      target: { kind: "port", detail: "Kullanici portu" },
      params: { port_mode: "access", nac_8021x: true, port_security: true },
      unknown: {},
      notApplicable: ["trunk_allowed_all"],
      questions: [{ param: "vlan_purpose", questionIds: ["vlan:10"] }],
    });
    const text = gi(1).lines.map((n) => lines[n - 1]!.trim());
    expect(text).toContain("interface GigabitEthernet1/0/1");
    expect(text).toContain("dot1x system-auth-control");
    expect(text).toContain("switchport port-security");
    expect(text).not.toContain("switchport port-security maximum 2");
  });

  it("treats missing 802.1X and port security as disabled", () => {
    expect(gi(2).params).toMatchObject({ nac_8021x: false, port_security: false });
    expect(gi(2).defaults).toEqual(["nac_8021x", "port_security"]);
  });

  it("does not call open mode or half configured NAC enabled", () => {
    expect(gi(3).params.nac_8021x).toBeUndefined();
    expect(gi(3).unknown.nac_8021x).toEqual({ reason: "open_mode" });
    const half = parseConfig(
      "interface GigabitEthernet1/0/1\n switchport mode access\n authentication port-control auto\n dot1x pae authenticator\n",
      "cisco_ios",
    );
    expect(half.facts[0]!.unknown.nac_8021x).toEqual({ reason: "incomplete_nac" });
  });

  it("marks a port without an explicit mode as unknown", () => {
    expect(gi(5).unknown.port_mode).toEqual({ reason: "not_shown" });
    expect(gi(5).questions[0]!.questionIds).toEqual(["vlan:1"]);
  });

  it("applies templates, and reports undefined ones as unknown", () => {
    expect(gi(6).params).toMatchObject({ port_mode: "access", nac_8021x: true });
    expect(gi(7).unknown).toMatchObject({
      nac_8021x: { reason: "unresolved_template" },
      port_security: { reason: "unresolved_template" },
    });
  });

  it("reads trunk VLAN lists including the default", () => {
    expect(gi(8).params.trunk_allowed_all).toBe(false);
    expect(port("Port-channel1").params.trunk_allowed_all).toBe(true);
    expect(port("Port-channel1").notApplicable).toEqual(["vlan_purpose"]);
    const all = parseConfig(
      "interface GigabitEthernet1/0/1\n switchport mode trunk\n switchport trunk allowed vlan 1-2000\n switchport trunk allowed vlan add 2001-4094\n",
      "cisco_ios",
    );
    expect(all.facts[0]!.params.trunk_allowed_all).toBe(true);
  });

  it("lists skipped ports with a reason", () => {
    expect(p.skipped.map((s) => [s.name, s.reason])).toEqual([
      ["GigabitEthernet0/0", "routed"],
      ["GigabitEthernet1/0/4", "shutdown"],
      ["GigabitEthernet1/0/23", "channel_member"],
    ]);
  });

  it("reads management protocols across all vty lines", () => {
    const m = p.facts.find((f) => f.operationCode === "SW_MGMT_ACCESS")!;
    expect(m.params.mgmt_protocols).toEqual(["http", "snmp", "ssh", "telnet"]);
    expect(m.unknown.mgmt_protocols!.maybe).toEqual(["ping"]);
  });

  it("does not guess management defaults that are not shown", () => {
    const m = parseConfig("hostname X\nline vty 0 4\n login\n", "cisco_ios").facts[0]!;
    expect(m.params.mgmt_protocols).toEqual([]);
    expect(m.unknown.mgmt_protocols!.maybe).toEqual(["http", "https", "ping", "ssh", "telnet"]);
  });

  it("lists unevaluated sections without values", () => {
    const names = p.ignoredSections.map((x) => x.name);
    expect(names).toContain("tacacs server");
    expect(p.ignoredSections.find((x) => x.name === "username")?.count).toBe(2);
    expect(names.join(" ")).not.toMatch(/admin|yedek|Building/);
  });

  it("asks each VLAN once and shows its name", () => {
    expect(p.questions.map((q) => [q.id, q.detail, q.usedBy])).toEqual([
      ["vlan:1", null, 1],
      ["vlan:10", "KULLANICI", 3],
      ["vlan:99", "YONETIM", 1],
    ]);
  });
});

describe("FortiOS", () => {
  const p = parseConfig(FORTIOS_SAMPLE, "fortios");
  const get = (op: string, name: string): ConfigFact =>
    p.facts.find((f) => f.operationCode === op && f.target.name === name)!;

  it("reads device info", () => {
    expect(p).toMatchObject({
      hostname: "FW-MERKEZ",
      osVersion: "FGT60F-7.4.4-FW-build2662-240514",
    });
  });

  it("reads management access per interface", () => {
    expect(get("FW_MGMT_ACCESS", "internal").params).toEqual({
      mgmt_protocols: ["http", "https", "ping", "telnet"],
      restricted_source: false,
    });
    expect(p.skipped.filter((s) => s.kind === "interface").map((s) => [s.name, s.reason])).toEqual([
      ["dmz", "no_management"],
      ["vpn-sube", "no_management"],
      ["port9", "disabled"],
    ]);
  });

  it("accepts trusted hosts only when every admin has one", () => {
    const only = FORTIOS_SAMPLE.replace(/ {4}edit "yedek"\n.*\n {4}next\n/, "");
    const f = parseConfig(only, "fortios").facts[0]!;
    expect(f.params.restricted_source).toBe(true);
    const localIn = `${FORTIOS_SAMPLE}config firewall local-in-policy\nedit 1\nnext\nend\n`;
    expect(parseConfig(localIn, "fortios").facts[0]!.unknown.restricted_source).toEqual({
      reason: "local_in_policy",
    });
  });

  it("reads policies, defaults and skipped ones", () => {
    expect(get("FW_POLICY_ADD", "1")).toMatchObject({
      target: { detail: "LAN-Internet" },
      params: { service_any: true, logging: "all" },
    });
    expect(get("FW_POLICY_ADD", "2")).toMatchObject({
      params: { service_any: false, logging: "utm" },
      defaults: ["logging"],
    });
    expect(get("FW_POLICY_ADD", "3")).toMatchObject({
      params: { logging: "disabled" },
      unknown: { source_zone: { reason: "any_interface" } },
    });
    expect(p.skipped.filter((s) => s.kind === "policy").map((s) => [s.name, s.reason])).toEqual([
      ["4", "deny_policy"],
      ["5", "disabled"],
    ]);
  });

  it("reads remote logging and leaves retention unknown", () => {
    const f = p.facts.find((x) => x.operationCode === "FW_LOG_CONFIG")!;
    expect(f.params.remote_syslog).toBe(true);
    expect(f.unknown.log_retention_days).toEqual({ reason: "not_in_config" });
  });

  it("unwraps VDOMs", () => {
    const v = parseConfig(
      `config vdom\nedit root\nconfig firewall policy\nedit 7\nset srcintf "a"\nset dstintf "b"\nset action accept\nset service "ALL"\nnext\nend\nnext\nend\nconfig global\nconfig system global\nset hostname "X"\nend\nend\n`,
      "fortios",
    );
    expect(v.hostname).toBe("X");
    expect(v.facts[0]!.target.name).toBe("root/7");
  });

  it("suggests zones only from an explicit role", () => {
    expect(p.questions.map((q) => [q.id, q.suggested])).toEqual([
      ["if:dmz", "dmz"],
      ["if:internal", "internal"],
      ["if:vpn-sube", null],
      ["if:wan1", "wan"],
    ]);
  });

  it("expands multi-interface policies and keeps unanswered zones unknown", () => {
    const answers = cleanAnswers(p.questions, {
      "if:wan1": "wan",
      "if:dmz": "dmz",
      "if:internal": "uydurma",
      "if:yok": "wan",
    });
    expect(answers).toEqual({ "if:wan1": "wan", "if:dmz": "dmz" });
    const r = resolveFact(get("FW_POLICY_ADD", "2"), answers);
    expect(r).toHaveLength(2);
    expect(r.map((x) => x.params.source_zone).sort()).toEqual(["wan", undefined]);
    expect(r.find((x) => !x.params.source_zone)!.unknown.source_zone).toEqual({
      reason: "not_answered",
    });
  });

  it("is deterministic", () => {
    expect(parseConfig(FORTIOS_SAMPLE, "fortios")).toEqual(p);
  });
});
