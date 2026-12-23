import { ConfigError } from "./types";

export interface Statement {
  line: number;
  endLine: number;
  tokens: string[];
  raw: string;
}

/** FortiOS config deyimleri; tırnak içindeki değerler (PEM, betik) birden çok satıra yayılabilir. */
export function statements(text: string): Statement[] {
  const lines = text.split("\n");
  const out: Statement[] = [];
  let i = 0;
  while (i < lines.length) {
    const first = lines[i]!;
    if (first.trim() === "" || first.trimStart().startsWith("#")) {
      i++;
      continue;
    }
    const start = i;
    const tokens: string[] = [];
    let token: string | null = null;
    let quoted = false;
    for (;;) {
      const line = lines[i]!;
      for (let c = 0; c < line.length; c++) {
        const ch = line[c]!;
        if (ch === "\\" && c + 1 < line.length) {
          token = (token ?? "") + line[++c]!;
        } else if (ch === '"') {
          quoted = !quoted;
          token ??= "";
        } else if (!quoted && /\s/.test(ch)) {
          if (token !== null) tokens.push(token);
          token = null;
        } else token = (token ?? "") + ch;
      }
      if (!quoted) break;
      token += "\n";
      i++;
      // Kapanmayan tırnak dosyanın kalanını yutar: maskeleme güvenilmez olur, dosya reddedilir.
      if (i >= lines.length) throw new ConfigError("malformed");
    }
    if (token !== null) tokens.push(token);
    out.push({
      line: start + 1,
      endLine: i + 1,
      tokens,
      raw: lines.slice(start, i + 1).join("\n"),
    });
    i++;
  }
  return out;
}

/** VDOM sarmalı ve `edit` kayıtları çıkarılmış bölüm yolu: "system snmp community". */
export function sectionPath(path: string[]): string {
  return path.filter((p) => !p.startsWith("edit:") && p !== "vdom" && p !== "global").join(" > ");
}

export interface FortiNode {
  name: string;
  line: number;
  sets: Map<string, { values: string[]; line: number }>;
  edits: FortiNode[];
  configs: FortiNode[];
}

const node = (name: string, line: number): FortiNode => ({
  name,
  line,
  sets: new Map(),
  edits: [],
  configs: [],
});

export function fortiTree(text: string): FortiNode {
  const root = node("", 0);
  const stack: { type: "config" | "edit"; node: FortiNode }[] = [{ type: "config", node: root }];
  for (const st of statements(text)) {
    const top = stack.at(-1)!;
    const [cmd, key] = st.tokens;
    if (cmd === "config") {
      const n = node(st.tokens.slice(1).join(" "), st.line);
      top.node.configs.push(n);
      stack.push({ type: "config", node: n });
    } else if (cmd === "edit") {
      const n = node(key ?? "", st.line);
      top.node.edits.push(n);
      stack.push({ type: "edit", node: n });
    } else if (cmd === "next") {
      if (top.type !== "edit") throw new ConfigError("malformed");
      stack.pop();
    } else if (cmd === "end") {
      // FortiOS'ta `end`, açık kalan `edit`i de kapatır.
      if (top.type === "edit") stack.pop();
      if (stack.length === 1) throw new ConfigError("malformed");
      stack.pop();
    } else if (cmd === "set" && key) {
      top.node.sets.set(key, { values: st.tokens.slice(2), line: st.line });
    } else if (cmd === "append" && key) {
      top.node.sets.get(key)?.values.push(...st.tokens.slice(2));
    }
  }
  if (stack.length !== 1) throw new ConfigError("malformed");
  return root;
}
