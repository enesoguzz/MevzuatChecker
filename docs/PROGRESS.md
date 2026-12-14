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
- [ ] CI yeşil (PR üzerinde doğrulanacak)

Faz 1 öncesi açık ürün soruları (alan uzmanı kararı bekleniyor):

- Hiç kural eşleşmezse gösterilecek durum ("Değerlendirilemedi / kapsam dışı" önerisi)
- Sonuç sıralaması ve `Rule.priority`'nin anlamı
- Kurumun tabi olmadığı mevzuattaki maddeler ve hiç maddesi kalmayan kuralların filtrelenmesi
- 5651 kapsamındaki kurum rolü profile alanı olarak gerekli mi
- KVKK içeriği: tam metin mi, özet + kaynak link mi
- Barındırma: Vercel mi, Türkiye'de kendi sunucu mu
