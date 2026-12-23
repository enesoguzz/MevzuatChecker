import { ciscoBlocks, type CiscoBlock, type CiscoLine } from "./cisco-lines";
import type { ConfigFact, SkippedTarget, UnknownReason } from "./types";

const PORT =
  /^interface ((?:(?:Fast|Gigabit|TwoGigabit|FiveGigabit|TenGigabit|TwentyFiveGigabit|FortyGigabit|HundredGigabit)?Ethernet|TwentyFiveGigE|FiftyGigE|FortyGigE|HundredGigE|FourHundredGigE|AppGigabitEthernet|Port-channel)[\d/.]+)$/i;
const HANDLED =
  /^(interface|line vty|vlan|hostname|version|template|end$|dot1x system-auth-control)/i;

interface Vendorless {
  hostname: string | null;
  osVersion: string | null;
  facts: ConfigFact[];
  vlanNames: Map<string, string>;
  skipped: SkippedTarget[];
  ignored: CiscoBlock[];
}

export function parseCisco(text: string): Vendorless {
  const blocks = ciscoBlocks(text);
  const find = (re: RegExp) => blocks.find((b) => re.test(b.text));
  const hostname = find(/^hostname /i)?.text.split(/\s+/)[1] ?? null;
  const osVersion = find(/^version /i)?.text.split(/\s+/)[1] ?? null;

  const vlanNames = new Map<string, string>();
  const templates = new Map<string, CiscoLine[]>();
  for (const b of blocks) {
    const vlan = /^vlan (\d+)$/i.exec(b.text)?.[1];
    const name = b.children
      .find((c) => /^name /i.test(c.text))
      ?.text.slice(5)
      .trim();
    if (vlan && name) vlanNames.set(vlan, name.replace(/^"|"$/g, ""));
    const template = /^template (\S+)$/i.exec(b.text)?.[1];
    if (template) templates.set(template, b.children);
  }

  const dot1xGlobal = find(/^dot1x system-auth-control$/i);
  const channels = new Set(
    blocks.map((b) => /^interface Port-channel(\d+)$/i.exec(b.text)?.[1]).filter(Boolean),
  );
  const facts: ConfigFact[] = [];
  const skipped: SkippedTarget[] = [];

  for (const b of blocks) {
    const name = PORT.exec(b.text)?.[1];
    if (!name) continue;
    const has = (re: RegExp) => b.children.some((c) => re.test(c.text));
    const channel = b.children
      .map((c) => /^channel-group (\d+)/i.exec(c.text)?.[1])
      .find((x) => x !== undefined);
    const reason = has(/^shutdown$/i)
      ? "shutdown"
      : has(/^(no switchport$|ip address|no ip address|vrf forwarding|ip vrf forwarding)/i) ||
          name.includes(".")
        ? "routed"
        : channel && channels.has(channel)
          ? "channel_member"
          : null;
    if (reason) skipped.push({ kind: "port", name, reason, line: b.n });
    else facts.push(portFact(b, name, templates, dot1xGlobal));
  }

  const management = managementFact(blocks, hostname);
  if (management) facts.push(management);

  return {
    hostname,
    osVersion,
    facts,
    vlanNames,
    skipped,
    ignored: blocks.filter(
      (b) =>
        !HANDLED.test(b.text) && !/^(no )?(ip http (secure-)?server$|snmp-server )/i.test(b.text),
    ),
  };
}

function portFact(
  block: CiscoBlock,
  name: string,
  templates: Map<string, CiscoLine[]>,
  dot1xGlobal: CiscoLine | undefined,
): ConfigFact {
  const fact: ConfigFact = {
    operationCode: "SW_PORT_ENABLE",
    target: {
      kind: "port",
      name,
      detail:
        block.children
          .find((c) => /^description /i.test(c.text))
          ?.text.slice(12)
          .trim() ?? null,
    },
    line: block.n,
    params: {},
    unknown: {},
    notApplicable: [],
    defaults: [],
    questions: [],
    lines: [block.n],
  };
  // Şablondan gelen ayarlar porta uygulanır; tanımı config'de olmayan şablon belirsizlik yaratır.
  const lines = [...block.children];
  let missingTemplate: CiscoLine | undefined;
  for (const c of block.children) {
    const t = /^source template (\S+)/i.exec(c.text)?.[1];
    if (!t) continue;
    const body = templates.get(t);
    if (body) lines.push(c, ...body);
    else missingTemplate = c;
  }
  const get = (re: RegExp) => {
    const l = lines.find((c) => re.test(c.text));
    if (l) fact.lines.push(l.n);
    return l;
  };
  const absent = (param: string, value: boolean) => {
    if (missingTemplate) {
      fact.unknown[param] = { reason: "unresolved_template" };
      fact.lines.push(missingTemplate.n);
    } else {
      fact.params[param] = value;
      fact.defaults.push(param);
    }
  };

  const mode = get(/^switchport mode /i)
    ?.text.split(/\s+/)[2]
    ?.toLowerCase();
  if (mode === "access" || mode === "trunk") fact.params.port_mode = mode;
  else {
    fact.unknown.port_mode = {
      reason: mode ? "dynamic_mode" : missingTemplate ? "unresolved_template" : "not_shown",
    };
  }

  readNac(fact, get, absent, dot1xGlobal);

  if (get(/^switchport port-security$/i)) fact.params.port_security = true;
  else absent("port_security", false);

  if (mode === "access") fact.notApplicable.push("trunk_allowed_all");
  else {
    const allowed = lines.filter((c) => /^switchport trunk allowed vlan /i.test(c.text));
    fact.lines.push(...allowed.map((c) => c.n));
    if (mode !== "trunk") {
      fact.unknown.trunk_allowed_all = { reason: fact.unknown.port_mode!.reason };
    } else if (allowed.length === 0) absent("trunk_allowed_all", true);
    else {
      fact.params.trunk_allowed_all = coversAllVlans(
        allowed.map((c) => c.text.replace(/^switchport trunk allowed vlan (add )?/i, "")),
      );
    }
  }

  if (mode === "trunk") fact.notApplicable.push("vlan_purpose");
  else {
    const access = get(/^switchport access vlan /i);
    const vlan = access?.text.split(/\s+/)[3] ?? "1";
    if (!access && missingTemplate) {
      fact.unknown.vlan_purpose = { reason: "unresolved_template" };
    } else if (/^\d+$/.test(vlan)) {
      fact.questions.push({ param: "vlan_purpose", questionIds: [`vlan:${vlan}`] });
      if (!access) fact.defaults.push("vlan_purpose");
    } else fact.unknown.vlan_purpose = { reason: "not_in_config" };
  }
  return fact;
}

/**
 * 802.1X/NAC yalnızca port gerçekten kimlik doğrulama olmadan erişim vermiyorsa "etkin" sayılır.
 * `authentication open` ve `access-session closed` olmayan IBNS 2.0 portu erişimi baştan açar
 * (izleme modu): etkin denmez, belirlenemedi denir.
 */
function readNac(
  fact: ConfigFact,
  get: (re: RegExp) => CiscoLine | undefined,
  absent: (param: string, value: boolean) => void,
  dot1xGlobal: CiscoLine | undefined,
) {
  const control = get(/^(authentication|access-session|dot1x) port-control auto$/i);
  if (!control) {
    absent("nac_8021x", false);
    return;
  }
  const unknown = (reason: UnknownReason) => (fact.unknown.nac_8021x = { reason });
  const mab = get(/^mab\b/i);
  const pae = get(/^dot1x pae (authenticator|both)$/i);
  const legacy = /^dot1x/i.test(control.text);
  if (pae && dot1xGlobal) fact.lines.push(dot1xGlobal.n);
  if (!mab && !((pae || legacy) && dot1xGlobal)) return unknown("incomplete_nac");
  const open = get(/^authentication open$/i);
  const newStyle = /^access-session/i.test(control.text);
  if (open || (newStyle && !get(/^access-session closed$/i))) return unknown("open_mode");
  fact.params.nac_8021x = true;
}

function coversAllVlans(lists: string[]): boolean {
  const seen = new Set<number>();
  for (const part of lists.join(",").split(",")) {
    const p = part.trim().toLowerCase();
    if (p === "all") return true;
    const m = /^(\d+)(?:-(\d+))?$/.exec(p);
    if (!m) continue;
    const to = Math.min(Number(m[2] ?? m[1]), 4094);
    for (let v = Number(m[1]); v <= to; v++) seen.add(v);
  }
  return seen.size >= 4094;
}

/** Yönetim protokolleri. Config'de yazmayan Telnet/SSH/HTTP varsayılanı sürüme bağlıdır: olası sayılır. */
function managementFact(blocks: CiscoBlock[], hostname: string | null): ConfigFact | null {
  const known = new Set<string>();
  const maybe = new Set<string>(["ping"]);
  const lines: number[] = [];

  const vty = blocks.filter((b) => /^line vty /i.test(b.text));
  if (vty.length === 0) ["telnet", "ssh"].forEach((p) => maybe.add(p));
  for (const b of vty) {
    const input = b.children.find((c) => /^transport input /i.test(c.text));
    lines.push(b.n);
    if (!input) {
      ["telnet", "ssh"].forEach((p) => maybe.add(p));
      continue;
    }
    lines.push(input.n);
    const values = input.text.toLowerCase().split(/\s+/).slice(2);
    for (const p of ["telnet", "ssh"])
      if (values.includes(p) || values.includes("all")) known.add(p);
  }
  for (const [protocol, command] of [
    ["http", "ip http server"],
    ["https", "ip http secure-server"],
  ] as const) {
    const line = blocks.find((b) => b.text.toLowerCase().replace(/^no /, "") === command);
    if (!line) maybe.add(protocol);
    else {
      lines.push(line.n);
      if (!/^no /i.test(line.text)) known.add(protocol);
    }
  }
  const snmp = blocks.filter((b) => /^snmp-server /i.test(b.text));
  const agent = snmp.filter((b) => /^snmp-server (community|group|user)\b/i.test(b.text));
  if (agent.length > 0) {
    known.add("snmp");
    lines.push(...agent.map((b) => b.n));
  } else if (snmp.length > 0) maybe.add("snmp");

  for (const p of known) maybe.delete(p);
  return {
    operationCode: "SW_MGMT_ACCESS",
    target: { kind: "device", name: hostname ?? "—", detail: null },
    line: lines.length > 0 ? Math.min(...lines) : null,
    params: { mgmt_protocols: [...known].sort() },
    unknown: { mgmt_protocols: { reason: "not_shown", maybe: [...maybe].sort() } },
    notApplicable: [],
    defaults: [],
    questions: [],
    lines,
  };
}
