import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: ["packages/*", "apps/web"],
    // Entegrasyon testleri aynı test veritabanını paylaşır; dosyalar sırayla çalışır.
    fileParallelism: false,
  },
});
