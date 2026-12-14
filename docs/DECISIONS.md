# Teknik Kararlar

Format: tarih — karar — gerekçe. Ürün kararları burada değil, alan uzmanının onayıyla alınır.

## 2026-12-14 — Faz 0

- **Auth: Better Auth (Auth.js yerine).** Auth.js'in bakımı Better Auth ekibine geçti ve yeni projelere
  Better Auth öneriliyor. Organization (multi-tenant) eklentisi ve Microsoft Entra ID SSO desteği var.
  Kullanıcı onayladı. Kurulum Faz 1'de.
- **Node 24 LTS** (`.nvmrc`, CI); lokalde `>=22.12` desteklenir (Prisma 7 gereksinimi).
- **TypeScript 6.0**, 7.x değil: typescript-eslint ve eslint-config-next henüz `<6.1` destekliyor.
- **ESLint 9 (flat config)**, 10 değil: eslint-plugin-react (eslint-config-next bağımlılığı) ESLint 10'u
  desteklemiyor. Tek kök `eslint.config.mjs`; Next kuralları yalnızca `apps/web/**`'e uygulanır.
- **Ayrı `packages/config` yok.** Ortak `tsconfig.base.json`, `eslint.config.mjs`, `.prettierrc.json` repo
  kökünde; tek uygulama için ayrı paket gereksiz karmaşıklık.
- **Turborepo yok (şimdilik).** `pnpm -r` yeterli; build süreleri uzarsa eklenir.
- **İç paketler derlenmez** (just-in-time): `exports` → `src/index.ts`; Next `transpilePackages`, Vitest
  doğrudan TS çalıştırır.
- **Prisma 7.10** (8.x henüz RC). `prisma-client` generator + `@prisma/adapter-pg`. pgvector eklentisi şemada
  `postgresqlExtensions` yerine elle yazılmış migration ile açılıyor (drift oluşmadığı doğrulandı).
- **Tek `.env` repo kökünde.** `next.config.ts` ve `prisma.config.ts` bunu yükler; ortamda tanımlı
  değişkenler ezilmez.
- **Postgres 17 + pgvector** (`pgvector/pgvector:pg17`). Lokalde test için ayrı `uyumkontrol_test` DB; CI'da
  tek DB.
- **i18n: next-intl**, `localePrefix: as-needed` (Türkçe `/`, İngilizce `/en`), `localeDetection: false`
  (İngilizce içerik hazır olana kadar tarayıcı diline göre yönlendirme yok). `tr.json` kaynak; anahtar
  eşitliği unit testle korunur. Saat dilimi `Europe/Istanbul`.
- **Next.js `proxy.ts`** (Next 16'da middleware'in yeni adı) yalnızca yerel yönlendirmesi için.
- **`output: standalone` yalnızca `NEXT_OUTPUT=standalone` ile**: `next start` standalone ile çalışmıyor;
  Docker imajı (Faz 10) bu değişkenle derlenecek. Barındırma kararı açık.
- **shadcn/ui** elle kuruldu (`components.json`, `cn`, `Button`); `radix-ui` birleşik paketi, new-york stili.
- **Playwright 1.63** (ortamdaki tarayıcıyla uyumlu); e2e lokalde `next dev`, CI'da `next start` ile çalışır.
- **Kural koşul dili (Faz 2 için öneri):** json-logic yerine kendi küçük JSON koşul şemamız
  (`all/any/not` + alan operatörleri, zod ile doğrulanır). Admin panelinde görsel editör ve koşulların
  işlem parametre şemasına göre statik doğrulanması daha kolay. Faz 2 planında kesinleşecek.
- **LLM eval'ları CI'da varsayılan olarak çalışmaz** (API anahtarı ve maliyet); manuel/zamanlanmış iş.
