import { bannerDelimiter } from "./cisco-lines";
import { sectionPath, statements } from "./fortios-statements";
import type { ConfigVendor } from "./types";

/**
 * Gizli değer maskeleme.
 *
 * İlkeler:
 * - Şüphede maskele: gereksiz maskelenen değer sorun değil, sızan parola sorundur.
 * - Satır sayısı ve satır numaraları değişmez; bulgular maskeli kopyadaki satırlara işaret eder.
 * - Tarama maskeli metin üzerinde yapılır; bu yüzden değerlendirmede kullanılan ayarlar maskelenmez.
 * - Kullanıcı adları ve IP adresleri gizli değer sayılmaz (ürün kararı 2026-12-23).
 */
export const MASK = "********";

// Değer kalıpları `\"` gibi kaçış çiftlerini bölmez ve çıplak tırnağı yutmaz: maskeli metin de
// aynı biçimde ayrıştırılabilmeli. Uzunluk sınırları, kötü niyetli dosyada işlem süresini sınırlar.
const URL_CREDENTIALS = /([a-z][a-z0-9+.-]{0,15}:\/\/)(?:\\.|[^\s"\\]){0,500}@/gi;
const HASH = /\$\w{1,3}\$(?:\\.|[^\s"\\])+/g;
/** Sertifika, anahtar ve karma parçaları: uzun kesintisiz base64/hex. */
const LONG_TOKEN = /[A-Za-z0-9+/=]{32,}/g;
/** Serbest metin (açıklama, banner, betik) içindeki "parola: x" kalıpları. */
const IN_TEXT =
  /((?<![\p{L}\p{N}])(?:pass(?:word|wd|phrase|code)?|pwd|parola(?:sı|si)?|[şs][iİ]fre(?:si)?|secret|psk|pin|token|api[-_ ]?key)(?:\s*[:=]\s*|\s+is\s+|\s+)(?:\\?["'])?)((?:(?!\^C|\u0003)(?:\\.|[^\s"\\]))+)/giu;

function maskCommon(s: string): string {
  return s.replace(URL_CREDENTIALS, `$1${MASK}@`).replace(HASH, MASK).replace(LONG_TOKEN, MASK);
}

const maskText = (s: string) => maskCommon(s.replace(IN_TEXT, `$1${MASK}`));

export function maskConfig(text: string, vendor: ConfigVendor): string {
  return vendor === "cisco_ios" ? maskCisco(text) : maskFortios(text);
}

// ───────────────────────────── Cisco IOS / IOS-XE ─────────────────────────────

/** Gizli değer taşıyan anahtar kelimeler; kelimeden sonraki her şey maskelenir. */
const CISCO_SECRET =
  /^(.*?(?<![\w-])[\w-]*(?:password|passwd|passphrase|secret|psk|key|key-string|token|pass|pw))\s+(\S.*)$/i;
const CISCO_AUTH_STRING =
  /^(\s*(?:standby|vrrp|glbp|ip nhrp|isis|ip vrrp)\b.*?\bauthentication)\s+(\S.*)$/i;
const SNMP_HOST_WORDS = new Set([
  ..."traps informs version 1 2c 3 auth noauth priv vrf udp-port".split(" "),
]);

function maskSnmp(line: string): string | null {
  const community = /^(\s*snmp-server community)\s+("[^"]*"|\S+)(.*)$/i.exec(line);
  if (community) return `${community[1]} ${MASK}${community[3]}`;

  const host = /^(\s*snmp-server host\s+\S+)(.*)$/i.exec(line);
  if (host) {
    let prev = "";
    let done = false;
    const rest = host[2]!.replace(/\S+/g, (w) => {
      const keep =
        done || SNMP_HOST_WORDS.has(w.toLowerCase()) || prev === "vrf" || prev === "udp-port";
      prev = w.toLowerCase();
      if (keep) return w;
      done = true;
      return MASK;
    });
    return host[1]! + rest;
  }

  // snmp-server user AD GRUP v3 auth sha PAROLA priv aes 128 PAROLA — ilk auth/priv/encrypted sonrası.
  const user = /^(\s*snmp-server user\s+\S+\s+\S+.*?\s(?:encrypted|auth|priv))\s+.*$/i.exec(line);
  if (user) return `${user[1]} ${MASK}`;
  return null;
}

/** IOS satırları kısadır; bundan uzun satır config değildir, içeriğine bakılmadan maskelenir. */
const CISCO_LINE_MAX = 2000;

function maskCiscoLine(line: string): string {
  if (line.length > CISCO_LINE_MAX) return MASK;
  if (/^key chain \S+$/i.test(line)) return line;
  const snmp = maskSnmp(line);
  if (snmp !== null) return maskCommon(snmp);
  const m = CISCO_AUTH_STRING.exec(line) ?? CISCO_SECRET.exec(line);
  if (m) return `${maskCommon(m[1]!)} ${MASK}`;
  return maskText(line);
}

function maskCisco(text: string): string {
  let inCertificate = false;
  let inKeyString = false;
  let banner: string | null = null;
  return text
    .split("\n")
    .map((line) => {
      const trimmed = line.trim();
      if (banner !== null) {
        if (line.includes(banner)) banner = null;
        return maskText(line);
      }
      if (inCertificate) {
        if (/^quit$/i.test(trimmed)) {
          inCertificate = false;
          return line;
        }
        return trimmed === "" ? line : `  ${MASK}`;
      }
      if (inKeyString) {
        if (/^(exit|quit|!)$/i.test(trimmed)) {
          inKeyString = false;
          return line;
        }
        return trimmed === "" ? line : `  ${MASK}`;
      }
      if (/^\s+certificate\s/i.test(line)) {
        // "certificate self-signed 01 nvram:..." tek satırlıktır; onaltılık gövde alt satırda gelir.
        inCertificate = !/nvram:|flash:/i.test(line);
        return maskText(line);
      }
      if (/^key-string$/i.test(trimmed)) {
        inKeyString = true;
        return line;
      }
      banner = bannerDelimiter(line);
      if (banner !== null) return maskText(line);
      return maskCiscoLine(line);
    })
    .join("\n");
}

// ───────────────────────────── FortiOS ─────────────────────────────

const FORTI_SECRET =
  /pass(?:w(?:or)?d|phrase|code)|pwd|secret|psk|token|private|(?:^|-)key\d*$|(?:auth|enc|priv|ssl|api|public)-?key|cert(?:ificate)?$|^(?:ca|csr|crl)$/i;
/** Değerlendirmede kullanılan alanlar: metin kalıplarıyla maskelenmez. */
const FORTI_FACT_KEYS = new Set([
  ..."srcintf dstintf service interface member role allowaccess vdom type".split(" "),
]);

const STRUCTURE = new Set(["config", "edit", "next", "end", "unset"]);

function maskFortios(text: string): string {
  const lines = text.split("\n");
  const path: string[] = [];
  for (const st of statements(text)) {
    const [cmd, key] = st.tokens;
    if (cmd === "config") path.push(st.tokens.slice(1).join(" "));
    else if (cmd === "edit") path.push(`edit:${key ?? ""}`);
    else if (cmd === "next") path.pop();
    else if (cmd === "end") {
      if (path.at(-1)?.startsWith("edit:")) path.pop();
      path.pop();
    }
    if ((cmd !== "set" && cmd !== "append") || !key) {
      if (!cmd || !STRUCTURE.has(cmd)) {
        for (let n = st.line; n <= st.endLine; n++) lines[n - 1] = maskText(lines[n - 1]!);
      }
      continue;
    }
    const section = sectionPath(path);
    const value = st.raw.slice(st.raw.indexOf(key) + key.length);
    const secret =
      FORTI_SECRET.test(key) ||
      /^\s*ENC\s/.test(value) ||
      value.includes("-----BEGIN") ||
      (section === "system snmp community" && key === "name") ||
      (section.includes("http-headers") && key === "value");
    if (secret) {
      const indent = /^\s*/.exec(lines[st.line - 1]!)![0];
      lines[st.line - 1] = `${indent}${cmd} ${key} ${MASK}`;
      for (let n = st.line + 1; n <= st.endLine; n++) lines[n - 1] = MASK;
    } else if (!FORTI_FACT_KEYS.has(key)) {
      for (let n = st.line; n <= st.endLine; n++) {
        const l = lines[n - 1]!;
        const at = n === st.line ? l.indexOf(key) + key.length : 0;
        lines[n - 1] = l.slice(0, at) + maskText(l.slice(at));
      }
    }
  }
  return lines.join("\n");
}
