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

// Uygulama başka bir genel adresin arkasında çalışıyorsa (ör. GitHub Codespaces yönlendirilmiş portu),
// tarayıcının gördüğü host BETTER_AUTH_URL'dir; sunucuya ise Host: localhost:3000 gelir. Bu host'u
// Server Action CSRF denetimine ve geliştirme sunucusunun izinli kaynaklarına ekleriz.
const publicUrl = process.env.BETTER_AUTH_URL ? new URL(process.env.BETTER_AUTH_URL) : null;
const proxiedPublicUrl = publicUrl && publicUrl.hostname !== "localhost" ? publicUrl : null;

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  // Docker imajı için standalone çıktı (Vercel ya da Türkiye'de kendi sunucumuz seçeneği açık kalır).
  // `next start` standalone ile çalışmadığından yalnızca imaj derlerken açılır.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  transpilePackages: [
    "@uyumkontrol/shared",
    "@uyumkontrol/config-parser",
    "@uyumkontrol/rules-engine",
    "@uyumkontrol/db",
    "@uyumkontrol/content",
  ],
  // PDF raporunun Türkçe karakterli fontları çalışma anında diskten okunur; dağıtım paketine girmeli.
  outputFileTracingIncludes: {
    "/api/tarama/[id]/rapor": ["./node_modules/dejavu-fonts-ttf/ttf/DejaVuSans{,-Bold,Mono}.ttf"],
  },
  poweredByHeader: false,
  ...(proxiedPublicUrl && { allowedDevOrigins: [proxiedPublicUrl.hostname] }),
  experimental: {
    // Kanıt dosyası en fazla 10 MB (packages/content EVIDENCE_FILE_MAX_BYTES) + form alanları.
    proxyClientMaxBodySize: "11mb",
    serverActions: {
      bodySizeLimit: "11mb",
      ...(proxiedPublicUrl && { allowedOrigins: [proxiedPublicUrl.host] }),
    },
  },
};

export default withNextIntl(nextConfig);
