# UyumKontrol — Geliştirici Rehberi (CLAUDE.md)

Siber güvenlik mevzuat uyum kontrol platformu. Network/güvenlik ekipleri cihazda değişiklik yapmadan
önce işlemi seçer; platform ilgili mevzuat maddelerini, sonucu (Uygun / Koşullu Uygun / Riskli /
Uygun Değil), yapılacak/yapılmayacakları ve saklanacak kanıtları verir, kontrolün kaydını tutar.

## Değişmez kurallar

1. **Mevzuat metni, madde numarası veya hukuki yükümlülük UYDURMA.** Bilinmeyen içerik `PLACEHOLDER`
   olarak işaretlenir ve `review_status = draft` kalır. İçeriği alan uzmanı doldurur/doğrular.
2. **Uyum kararını LLM vermez.** Kararı `packages/rules-engine` (deterministik, saf) verir. LLM yalnızca
   serbest metni taksonomiye çevirir (kullanıcı onaylar) ve motor çıktısını yeni bilgi eklemeden özetler.
3. Aynı girdi → aynı çıktı. Her sonuç madde referansı ve kural sürümüyle izlenebilir olmalı.
4. Yalnızca `published` içerik son kullanıcıya görünür.
5. Tüm DB sorguları tenant kapsamlı yardımcı katmandan geçer (Faz 1'den itibaren).
6. Kullanıcıya görünen tüm metinler `apps/web/messages/*.json` içinde (kaynak dil: `tr`).
7. LLM çağrıları tek servis modülünden (`packages/llm`, Faz 4): timeout, retry, maliyet logu, prompt sürümü.

## Çalışma şekli

- Her fazın başında kısa teknik plan → onay → kod. Faz sonunda kabul kriterleri + testler +
  `docs/PROGRESS.md` güncellemesi.
- Ürün belirsizliği → sor. Teknik karar → makul varsayım + `docs/DECISIONS.md`.
- Küçük, anlamlı commit'ler, Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `test:`…).

## Klasör yapısı

```
apps/web/               Next.js 16 (App Router) — UI + route handlers
  src/app/[locale]/     sayfalar (tr varsayılan, en /en altında)
  src/app/api/          route handler'lar (ör. /api/health)
  src/i18n/             next-intl yönlendirme ve istek yapılandırması
  src/components/ui/    shadcn/ui bileşenleri
  messages/             i18n dosyaları (tr.json kaynak)
  e2e/                  Playwright testleri
packages/shared/        domain tipleri + zod şemaları (framework bağımsız)
packages/rules-engine/  kural motoru (saf TS, framework/DB bağımsız)
packages/db/            Prisma şeması, migration'lar, istemci
docker/                 docker-compose (Postgres 17 + pgvector)
docs/                   PROGRESS.md, DECISIONS.md
evals/                  LLM eşleştirme eval setleri (Faz 4)
```

Sonraki fazlarda: `packages/llm`, `packages/fortios-parser`, `packages/billing`.

## Komutlar

| Komut                         | Açıklama                                                                              |
| ----------------------------- | ------------------------------------------------------------------------------------- |
| `cp .env.example .env`        | Ortam değişkenleri (tek `.env`, repo kökünde)                                         |
| `pnpm install`                | Bağımlılıklar + Prisma client üretimi                                                 |
| `pnpm db:up` / `pnpm db:down` | Lokal Postgres (pgvector)                                                             |
| `pnpm db:deploy`              | Migration'ları uygula (test DB için `DATABASE_URL=$DATABASE_URL_TEST pnpm db:deploy`) |
| `pnpm db:migrate`             | Yeni migration oluştur (geliştirme)                                                   |
| `pnpm dev`                    | Web uygulaması (http://localhost:3000)                                                |
| `pnpm lint` / `pnpm format`   | ESLint / Prettier                                                                     |
| `pnpm typecheck`              | Tüm paketlerde tip kontrolü                                                           |
| `pnpm test`                   | Vitest (unit + DB entegrasyon; DB yoksa entegrasyon testleri atlanır)                 |
| `pnpm test:e2e`               | Playwright (lokalde dev sunucusu, CI'da `next start`)                                 |
| `pnpm build`                  | Üretim derlemesi (`NEXT_OUTPUT=standalone` ile Docker çıktısı)                        |

## Kod kuralları

- TypeScript strict (+ `noUncheckedIndexedAccess`). `any` yok; tip import'ları `import type`.
- İç paketler derlenmez; `exports` doğrudan `src/index.ts`'e işaret eder, Next `transpilePackages` ile derler.
- `rules-engine` ve `shared` içinde `next`, `react`, `@prisma/*`, `@uyumkontrol/db` import'u ESLint ile yasak.
- Testler kaynak dosyanın yanında: `*.test.ts`. E2E: `apps/web/e2e/*.spec.ts`.
- Prisma 7: `prisma.config.ts` repo kökündeki `.env`'i yükler; client `src/generated/prisma`'ya üretilir
  (git'e girmez), Postgres'e `@prisma/adapter-pg` ile bağlanılır.
- Teknoloji kararlarının gerekçeleri: `docs/DECISIONS.md`.
