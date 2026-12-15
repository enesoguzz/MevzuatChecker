# İlerleme

## Faz 0 — Proje iskeleti ✅ (2026-12-14)

Yapılanlar:

- pnpm monorepo: `apps/web`, `packages/shared`, `packages/rules-engine`, `packages/db`
- Next.js 16 + Tailwind 4 + shadcn/ui altyapısı + next-intl (tr varsayılan, en hazır)
- Prisma 7 + PostgreSQL 17 + pgvector (Docker Compose), pgvector'ü açan ilk migration
- `/api/health`: DB bağlantısı ve pgvector kontrolü
- ESLint 9, Prettier, Vitest (workspace projeleri), Playwright smoke testleri
- GitHub Actions CI: format → lint → migrate → typecheck → test → build → e2e
- `CLAUDE.md`, `docs/DECISIONS.md`, `.env.example`

Kabul kriterleri:

- [x] `pnpm dev` ile boş uygulama açılıyor (Türkçe ana sayfa, `/api/health` 200)
- [x] `pnpm test` yeşil (8 test: unit + DB entegrasyon + i18n anahtar eşitliği)
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test:e2e` (3 test) lokalde yeşil
- [x] CI yeşil (PR #1)

Faz 1 öncesi açık ürün soruları (alan uzmanı kararı bekleniyor):

- Hiç kural eşleşmezse gösterilecek durum ("Değerlendirilemedi / kapsam dışı" önerisi)
- Sonuç sıralaması ve `Rule.priority`'nin anlamı
- Kurumun tabi olmadığı mevzuattaki maddeler ve hiç maddesi kalmayan kuralların filtrelenmesi
- 5651 kapsamındaki kurum rolü profile alanı olarak gerekli mi
- KVKK içeriği: tam metin mi, özet + kaynak link mi
- Barındırma: Vercel mi, Türkiye'de kendi sunucu mu

## Faz 1 — Veri modeli ve içerik yönetimi ✅ (2026-12-15)

Yapılanlar:

- Prisma şeması: mevzuat, madde, kontrol, eşleme, cihaz tipi, üretici, işlem, parametre, sürümlü kural,
  kurum, profil, üyelik, kontrol kaydı, kanıt, append-only denetim kaydı, Better Auth tabloları
- DB seviyesinde bütünlük: kural sürüm kısıtları, yayımlanmış kural değişmezliği, audit_log append-only
- `tenantDb`: kurum verisi için tenant kapsamlı erişim katmanı + izolasyon testleri
- `packages/content`: inceleme akışı (draft → reviewed → published → archived), kural sürümleme,
  değişiklik geçmişi, yalnızca-yayımlanmış katalog, CSV/JSON toplu içe aktarma (önizleme + uygula)
- `packages/shared`: kural koşul dili + parametre şemasına göre doğrulama, içe aktarma şemaları
- Better Auth ile e-posta/parola girişi; platform admini (`pnpm db:seed`)
- Admin paneli: özet, mevzuat/madde, kontrol + madde eşlemesi, cihaz tipi, işlem + parametre, kural +
  sürümler, içe aktarma, değişiklik geçmişi
- Katalog sayfası (`/islemler`): yalnızca yayımlanmış içerik
- Seed: 3 cihaz tipi × 3–4 işlem, 21 parametre, 8 kontrol, 14 örnek kural; mevzuat içeriği PLACEHOLDER,
  her şey draft
- İçe aktarma şablonları ve dokümantasyonu: `docs/import/`

Kabul kriterleri:

- [x] Admin panelden yeni bir işlem ve kural tanımlanıp yayımlanabiliyor (e2e: `admin-publish.spec.ts`)
- [x] Yalnızca `published` içerik son kullanıcıya görünüyor (e2e: taslak işlem katalogda yok; yayımlanmış
      işlem düzenlenince katalogdan çıkıyor; entegrasyon testleri: `content.test.ts`)
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test` (64 test), `pnpm build`, `pnpm test:e2e` (5 test) lokalde yeşil
- [ ] CI yeşil (PR üzerinde doğrulanacak)

Sonraki faz için notlar:

- Faz 2 motoru `getPublishedRulesForOperation` çıktısını ve `conditions` dilini kullanacak.
- Seed içeriğinin gerçek mevzuat içeriğiyle doldurulması ve doğrulanması alan uzmanında.
