import { describe, expect, it } from "vitest";
import { worstOutcome } from "./worst-outcome";

describe("worstOutcome", () => {
  it("returns undefined for no outcomes", () => {
    expect(worstOutcome([])).toBeUndefined();
  });

  it("picks the most severe outcome", () => {
    expect(worstOutcome(["compliant", "risky", "conditional"])).toBe("risky");
    expect(worstOutcome(["conditional", "non_compliant", "compliant"])).toBe("non_compliant");
  });

  it("is order independent (deterministic)", () => {
    const a = worstOutcome(["compliant", "conditional", "risky"]);
    const b = worstOutcome(["risky", "conditional", "compliant"]);
    expect(a).toBe(b);
  });
});
