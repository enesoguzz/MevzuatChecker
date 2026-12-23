import { ConfigError } from "./types";

/** `banner motd ^C...` satırında banner kapanmamışsa ayracı, aksi halde null döner. */
export function bannerDelimiter(line: string): string | null {
  const m = /^banner\s+(?:\S+\s+)??(\^C|\u0003|[^\w\s])(.*)$/i.exec(line);
  if (!m) return null;
  return m[2]!.includes(m[1]!) ? null : m[1]!;
}

export interface CiscoLine {
  n: number;
  text: string;
}

export interface CiscoBlock extends CiscoLine {
  children: CiscoLine[];
}

/** Girintiye göre üst satır + alt satırlar. Banner gövdeleri atlanır. */
export function ciscoBlocks(text: string): CiscoBlock[] {
  const blocks: CiscoBlock[] = [];
  let banner: string | null = null;
  text.split("\n").forEach((raw, i) => {
    if (banner !== null) {
      if (raw.includes(banner)) banner = null;
      return;
    }
    const line = raw.trimEnd();
    const t = line.trim();
    if (t === "" || t.startsWith("!")) return;
    if (/^\s/.test(line)) {
      blocks.at(-1)?.children.push({ n: i + 1, text: t });
      return;
    }
    blocks.push({ n: i + 1, text: t, children: [] });
    banner = bannerDelimiter(line);
  });
  // Kapanmayan banner dosyanın kalanını yutar: eksik sonuç vermektense dosya reddedilir.
  if (banner !== null) throw new ConfigError("malformed");
  return blocks;
}
