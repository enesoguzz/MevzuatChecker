import { defineProject } from "vitest/config";

export default defineProject({
  test: {
    name: "db",
    environment: "node",
    fileParallelism: false,
    include: ["src/**/*.test.ts"],
  },
});
