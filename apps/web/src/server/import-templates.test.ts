import { readFileSync } from "node:fs";
import path from "node:path";
import { csvRowsToBundle, IMPORT_ENTITIES, validateImportBundle } from "@uyumkontrol/shared";
import Papa from "papaparse";
import { describe, expect, it } from "vitest";

const dir = path.resolve(import.meta.dirname, "../../../../docs/import/csv");

describe("docs/import CSV templates", () => {
  it.each(IMPORT_ENTITIES)("%s.csv parses into a valid bundle", (entity) => {
    const text = readFileSync(path.join(dir, `${entity}.csv`), "utf8");
    const parsed = Papa.parse<Record<string, string>>(text, {
      header: true,
      skipEmptyLines: "greedy",
    });
    const { bundle, issues } = csvRowsToBundle(entity, parsed.data);
    expect(issues).toEqual([]);
    const r = validateImportBundle(bundle);
    expect(r.ok ? [] : r.issues).toEqual([]);
  });
});
