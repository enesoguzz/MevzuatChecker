import { describe, expect, it } from "vitest";
import { OUTCOMES, OUTCOME_SEVERITY, outcomeSchema } from "./outcome";

describe("outcome", () => {
  it("severity is strictly increasing in declaration order", () => {
    const severities = OUTCOMES.map((o) => OUTCOME_SEVERITY[o]);
    expect(severities).toEqual([...severities].sort((a, b) => a - b));
    expect(new Set(severities).size).toBe(OUTCOMES.length);
  });

  it("rejects unknown outcomes", () => {
    expect(outcomeSchema.safeParse("uygun").success).toBe(false);
    expect(outcomeSchema.parse("risky")).toBe("risky");
  });
});
