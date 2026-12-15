import { defineProject } from "vitest/config";

export default defineProject({
  test: {
    name: "content",
    environment: "node",
    fileParallelism: false,
    include: ["src/**/*.test.ts"],
  },
});
