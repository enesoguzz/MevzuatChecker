import { ConfigError, type ConfigVendor } from "./types";

/** Dosya baytlarını metne çevirir (UTF-8, BOM'lu UTF-16, son çare Windows-1254) ve satır sonlarını tekilleştirir. */
export function decodeConfig(data: Uint8Array): string {
  if (data.byteLength === 0) throw new ConfigError("empty");
  let text: string;
  if (data[0] === 0xff && data[1] === 0xfe) text = new TextDecoder("utf-16le").decode(data);
  else if (data[0] === 0xfe && data[1] === 0xff) text = new TextDecoder("utf-16be").decode(data);
  else {
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(data);
    } catch {
      text = new TextDecoder("windows-1254").decode(data);
    }
  }
  if (text.includes("\u0000")) throw new ConfigError("binary");
  // Banner ayracı bazı çıktılarda gerçek ETX karakteridir; IOS'un gösterdiği "^C" biçimine çevrilir.
  text = text
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .replaceAll("\u0003", "^C");
  if (text.trim() === "") throw new ConfigError("empty");
  return text;
}

/** Üreticiyi yalnızca belirgin işaretlerden tanır; emin değilse hata verir (kullanıcı seçer). */
export function detectVendor(text: string): ConfigVendor {
  if (/^#FGBK\|/.test(text)) throw new ConfigError("encrypted_backup");
  if (/^#config-version=/m.test(text) || /^config (system|firewall|vdom)\b/m.test(text)) {
    return "fortios";
  }
  if (
    /^!! IOS XR/m.test(text) ||
    /^(ASA Version|: Saved|PIX Version)/m.test(text) ||
    /^(feature \S+|vdc \S+ id \d+|version .*Bios)/m.test(text)
  ) {
    throw new ConfigError("unsupported_platform");
  }
  if (
    /^version \d+\.\d+\s*$/m.test(text) ||
    /^(line vty|interface (Vlan|\w*Ethernet|TwentyFiveGig|HundredGig|Port-channel))/m.test(text)
  ) {
    return "cisco_ios";
  }
  throw new ConfigError("unknown_vendor");
}
