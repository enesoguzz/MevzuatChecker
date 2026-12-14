import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import tr from "../../messages/tr.json";

function keys(obj: object, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === "object" ? keys(v as object, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}

describe("i18n messages", () => {
  it("every locale has the same keys as tr (source of truth)", () => {
    expect(keys(en).sort()).toEqual(keys(tr).sort());
  });
});
