import { existsSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// Tek .env dosyası repo kökünde durur (Prisma ve testlerle ortak).
// Ortamda zaten tanımlı değişkenler ezilmez.
const rootEnv = path.resolve(import.meta.dirname, "../../.env");
if (existsSync(rootEnv)) {
  process.loadEnvFile(rootEnv);
}

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  // Docker imajı için standalone çıktı (Vercel ya da Türkiye'de kendi sunucumuz seçeneği açık kalır).
  // `next start` standalone ile çalışmadığından yalnızca imaj derlerken açılır.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  transpilePackages: [
    "@uyumkontrol/shared",
    "@uyumkontrol/rules-engine",
    "@uyumkontrol/db",
    "@uyumkontrol/content",
  ],
  poweredByHeader: false,
};

export default withNextIntl(nextConfig);
