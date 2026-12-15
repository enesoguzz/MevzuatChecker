import { describe, expect, it } from "vitest";
import { canTransition } from "./review-status";

describe("content status transitions", () => {
  it("follows draft → reviewed → published", () => {
    expect(canTransition("draft", "reviewed")).toBe(true);
    expect(canTransition("reviewed", "published")).toBe(true);
  });

  it("does not allow skipping review", () => {
    expect(canTransition("draft", "published")).toBe(false);
  });

  it("allows rejecting a review and reviving archived content as draft", () => {
    expect(canTransition("reviewed", "draft")).toBe(true);
    expect(canTransition("archived", "draft")).toBe(true);
    expect(canTransition("published", "draft")).toBe(false);
  });
});
