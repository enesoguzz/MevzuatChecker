import { fortiTree, type FortiNode } from "./fortios-statements";
import type { ConfigFact, SkippedTarget } from "./types";

/** `set allowaccess` değerlerinden işlem parametresindeki protokollere. */
const PROTOCOLS = ["https", "ssh", "http", "telnet", "snmp", "ping"];
const MANAGEMENT = new Set(["https", "ssh", "http", "telnet", "snmp"]);
const ROLE_ZONE: Record<string, string> = { lan: "internal", wan: "wan", dmz: "dmz" };
const REMOTE_LOG =
  /^log (syslogd\d?|fortianalyzer\d?|fortianalyzer-cloud|fortiguard) (setting|override-setting)$/;
const HANDLED = new Set([
  "system global",
  "system interface",
  "system zone",
  "system admin",
  "firewall policy",
  "firewall local-in-policy",
]);

export interface InterfaceInfo {
  detail: string | null;
  suggested: string | null;
}

interface Scope {
  /** VDOM adı; tek VDOM'lu cihazda ve global bölümde boş. */
  vdom: string;
  configs: FortiNode[];
}

export function parseFortios(text: string) {
  const root = fortiTree(text);
  const scopes = splitScopes(root);
  const all = scopes.flatMap((s) => s.configs);
  const section = (name: string, from = all) => from.filter((c) => c.name === name);
  const setting = (n: FortiNode | undefined, key: string) => n?.sets.get(key)?.values[0];

  const global = section("system global")[0];
  const header = /^#config-version=([^:\n]*)/m.exec(text)?.[1] ?? null;
  const facts: ConfigFact[] = [];
  const skipped: SkippedTarget[] = [];
  const interfaces = new Map<string, InterfaceInfo>();

  // ── Arayüzler ve yönetim erişimi ──
  const ifaceNodes = section("system interface").flatMap((c) => c.edits);
  for (const i of ifaceNodes) {
    interfaces.set(i.name, {
      detail: setting(i, "alias") ?? setting(i, "description") ?? null,
      suggested: ROLE_ZONE[setting(i, "role") ?? ""] ?? null,
    });
  }
  const trusted = trustedHosts(section("system admin"), section("firewall local-in-policy"));
  const telnetOff = setting(global, "admin-telnet") === "disable";
  for (const i of ifaceNodes) {
    if (setting(i, "status") === "down") {
      skipped.push({ kind: "interface", name: i.name, reason: "disabled", line: i.line });
      continue;
    }
    const access = [
      i.sets.get("allowaccess"),
      ...i.configs
        .filter((c) => c.name === "secondaryip")
        .flatMap((c) => c.edits.map((e) => e.sets.get("allowaccess"))),
      i.configs.find((c) => c.name === "ipv6")?.sets.get("ip6-allowaccess"),
    ].filter((x) => x !== undefined);
    const protocols = PROTOCOLS.filter(
      (p) => access.some((a) => a.values.includes(p)) && !(p === "telnet" && telnetOff),
    );
    if (!protocols.some((p) => MANAGEMENT.has(p))) {
      skipped.push({ kind: "interface", name: i.name, reason: "no_management", line: i.line });
      continue;
    }
    // trusthost yalnızca IPv4'ü kısıtlar; arayüz IPv6 yönetimine de açıksa "kısıtlı" denmez.
    const ipv6 = i.configs
      .find((c) => c.name === "ipv6")
      ?.sets.get("ip6-allowaccess")
      ?.values.some((v) => MANAGEMENT.has(v));
    const restricted = ipv6 && trusted.value ? null : trusted.value;
    facts.push({
      operationCode: "FW_MGMT_ACCESS",
      target: { kind: "interface", name: i.name, detail: interfaces.get(i.name)!.detail },
      line: i.line,
      params: {
        mgmt_protocols: [...protocols].sort(),
        ...(restricted !== null && { restricted_source: restricted }),
      },
      unknown: restricted === null ? { restricted_source: { reason: trusted.reason } } : {},
      notApplicable: [],
      defaults: [],
      questions: [{ param: "interface_zone", questionIds: [`if:${i.name}`] }],
      lines: [i.line, ...access.map((a) => a.line), ...trusted.lines],
    });
  }

  // ── Firewall kuralları ──
  for (const scope of scopes) {
    // Arayüz adları cihazda tekildir; bölge (zone) adları VDOM'lar arasında tekrarlanabilir.
    const questionId = (n: string) =>
      !interfaces.has(n) && scope.vdom ? `if:${scope.vdom}/${n}` : `if:${n}`;
    for (const p of section("firewall policy", scope.configs).flatMap((c) => c.edits)) {
      const name = scope.vdom ? `${scope.vdom}/${p.name}` : p.name;
      const action = setting(p, "action") ?? "deny";
      const reason =
        setting(p, "status") === "disable" ? "disabled" : action === "deny" ? "deny_policy" : null;
      if (reason) skipped.push({ kind: "policy", name, reason, line: p.line });
      else facts.push(policyFact(p, name, questionId));
    }
  }

  // ── Merkezi log ──
  const logs = all.filter((c) => REMOTE_LOG.test(c.name));
  const remote = logs.filter((c) => setting(c, "status") === "enable");
  facts.push({
    operationCode: "FW_LOG_CONFIG",
    target: { kind: "device", name: setting(global, "hostname") ?? "—", detail: null },
    line: (remote[0] ?? logs[0])?.line ?? null,
    params: { remote_syslog: remote.length > 0 },
    unknown: { log_retention_days: { reason: "not_in_config" } },
    notApplicable: [],
    defaults: logs.length === 0 ? ["remote_syslog"] : [],
    questions: [],
    lines: (remote.length > 0 ? remote : logs).flatMap((c) =>
      ["status", "server"].map((k) => c.sets.get(k)?.line).filter((n) => n !== undefined),
    ),
  });

  return {
    hostname: setting(global, "hostname") ?? null,
    osVersion: header,
    facts,
    interfaces,
    skipped,
    ignored: all.filter((c) => !HANDLED.has(c.name) && !REMOTE_LOG.test(c.name)),
  };
}

/** `config vdom / edit X` ve `config global` sarmallarını açar. */
function splitScopes(root: FortiNode): Scope[] {
  const scopes: Scope[] = [{ vdom: "", configs: [] }];
  for (const c of root.configs) {
    if (c.name === "global") scopes[0]!.configs.push(...c.configs);
    else if (c.name === "vdom") {
      for (const v of c.edits) scopes.push({ vdom: v.name, configs: v.configs });
    } else scopes[0]!.configs.push(c);
  }
  return scopes;
}

/**
 * Kaynak kısıtı: tüm yöneticilerde trusted host varsa var; birinde bile yoksa yok. Kısıt local-in
 * policy ile de yapılabildiğinden, öyle bir politika varsa "yok" denmez, belirlenemedi denir.
 */
function trustedHosts(adminSections: FortiNode[], localIn: FortiNode[]) {
  const admins = adminSections.flatMap((c) => c.edits);
  if (admins.length === 0) return { value: null, reason: "not_shown" as const, lines: [] };
  const lines: number[] = [];
  let all = true;
  for (const a of admins) {
    const hosts = [...a.sets].filter(([k]) => /^trusthost\d+$/.test(k)).map(([, v]) => v);
    const open = hosts.length === 0 || hosts.some((h) => h.values[0]?.startsWith("0.0.0.0"));
    lines.push(a.line, ...hosts.map((h) => h.line));
    if (open) all = false;
  }
  if (!all && localIn.some((c) => c.edits.length > 0)) {
    return { value: null, reason: "local_in_policy" as const, lines };
  }
  return { value: all, reason: "not_shown" as const, lines };
}

function policyFact(p: FortiNode, name: string, questionId: (n: string) => string): ConfigFact {
  const fact: ConfigFact = {
    operationCode: "FW_POLICY_ADD",
    target: { kind: "policy", name, detail: p.sets.get("name")?.values[0] ?? null },
    line: p.line,
    params: {},
    unknown: {},
    notApplicable: [],
    defaults: [],
    questions: [],
    lines: [p.line],
  };
  const read = (key: string) => {
    const s = p.sets.get(key);
    if (s) fact.lines.push(s.line);
    return s?.values;
  };
  for (const [key, param] of [
    ["srcintf", "source_zone"],
    ["dstintf", "destination_zone"],
  ] as const) {
    const values = read(key);
    if (!values || values.length === 0) fact.unknown[param] = { reason: "not_shown" };
    else if (values.includes("any")) fact.unknown[param] = { reason: "any_interface" };
    else fact.questions.push({ param, questionIds: values.map(questionId) });
  }
  const service = read("service");
  if (service) fact.params.service_any = service.some((s) => s.toUpperCase() === "ALL");
  else if (read("internet-service")?.[0] === "enable") fact.params.service_any = false;
  else fact.unknown.service_any = { reason: "not_shown" };

  const log = read("logtraffic")?.[0];
  if (log === "all" || log === "utm") fact.params.logging = log;
  else if (log === "disable") fact.params.logging = "disabled";
  else {
    fact.params.logging = "utm";
    fact.defaults.push("logging");
  }
  return fact;
}
