import { defineProject } from "vitest/config";

export default defineProject({
  test: {
    name: "config-parser",
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
