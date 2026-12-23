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
5. Kurum verisine (kontroller, kanıtlar, üyelikler, profil, kurum denetim kaydı) yalnızca
   `tenantDb(prisma, orgId)` ile erişilir. Global içerik (mevzuat, işlem, kural) `packages/content`
   servisleriyle yönetilir; son kullanıcıya yalnızca `getPublished*` sorguları gösterilir.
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
    admin/              içerik yönetim paneli (yalnızca platform admini) + actions.ts (server actions)
      kural-deneme/     motoru örnek girdiyle çalıştırma (taslaklar dahil edilebilir)
    giris/              giriş (Better Auth, e-posta + parola)
    islemler/           yayımlanmış içerik kataloğu (son kullanıcı)
    (uygulama)/         son kullanıcı uygulaması (oturum + kurum üyeliği): kontrol/ sihirbazı, kontroller/ geçmiş,
                        taramalar/ config taraması
                        ve kayıt detayı, actions.ts
  src/app/api/          route handler'lar (/api/health, /api/auth/*)
  src/server/           sunucu yardımcıları: auth, session/yetki, action durum yardımcıları
  src/i18n/             next-intl yönlendirme ve istek yapılandırması
  src/components/ui/    shadcn/ui bileşenleri
  messages/             i18n dosyaları (tr.json kaynak)
  e2e/                  Playwright testleri
packages/shared/        domain tipleri + zod şemaları (framework bağımsız)
packages/rules-engine/  kural motoru (saf TS, framework/DB bağımsız)
packages/config-parser/ cihaz config okuyucu + maskeleme (saf TS; Cisco IOS/IOS-XE, FortiOS)
packages/db/            Prisma şeması, migration'lar, istemci, tenant kapsamlı katman (tenantDb)
packages/content/       içerik servisleri: inceleme akışı, kural sürümleme, katalog, motor girdisi, içe aktarma, seed
content/mevzuat/        resmî mevzuat paketleri (JSON, üretilmiş; elle düzenlenmez) + RAPOR.md
scripts/mevzuat/        PDF → paket çıkarım hattı (Python, CI dışında; README.md)
docker/                 docker-compose (Postgres 17 + pgvector)
.devcontainer/          GitHub Codespaces: kurulum + seed otomatik (setup.sh)
docs/                   PROGRESS.md, DECISIONS.md, import/ (CSV/JSON şablonları)
evals/                  LLM eşleştirme eval setleri (Faz 4)
```

Sonraki fazlarda: `packages/llm`, `packages/billing`.

## Komutlar

| Komut                         | Açıklama                                                                                          |
| ----------------------------- | ------------------------------------------------------------------------------------------------- |
| `cp .env.example .env`        | Ortam değişkenleri (tek `.env`, repo kökünde)                                                     |
| `pnpm install`                | Bağımlılıklar + Prisma client üretimi                                                             |
| `pnpm db:up` / `pnpm db:down` | Lokal Postgres (pgvector)                                                                         |
| `pnpm db:deploy`              | Migration'ları uygula (test DB için `DATABASE_URL=$DATABASE_URL_TEST pnpm db:deploy`)             |
| `pnpm db:migrate`             | Yeni migration oluştur (geliştirme); sonra `pnpm db:generate`                                     |
| `pnpm db:seed`                | Admin + resmî mevzuat paketleri + örnek işlem/kural içeriği (hepsi draft)                         |
| `pnpm db:demo`                | Yalnızca `DATABASE_URL_DEMO` (`*_demo`): ÖRNEK içerik yayımlı + demo kurum/kullanıcı/kontroller   |
| `pnpm dev`                    | Web uygulaması (http://localhost:3000)                                                            |
| `pnpm lint` / `pnpm format`   | ESLint / Prettier                                                                                 |
| `pnpm typecheck`              | Tüm paketlerde tip kontrolü                                                                       |
| `pnpm test`                   | Vitest (unit + DB entegrasyon; DB yoksa entegrasyon testleri atlanır)                             |
| `pnpm test:e2e`               | Playwright (lokalde dev sunucusu, CI'da `next start`); `DATABASE_URL_E2E` varsa ayrı DB/port 3100 |
| `pnpm build`                  | Üretim derlemesi (`NEXT_OUTPUT=standalone` ile Docker çıktısı)                                    |

## Codespaces

- `.devcontainer/` ile repo Codespaces'te kurulumsuz açılır (docker-in-docker Postgres, `setup.sh` migration + seed).
- Uygulama yönlendirilmiş genel adresin arkasındaysa `BETTER_AUTH_URL` o adres olmalı; `next.config.ts`
  bu host'u Server Action `allowedOrigins` ve `allowedDevOrigins`'e ekler. Port 3000 private kalmalı.

## İçerik modeli (Faz 1)

- Durumlar: `draft → reviewed → published → archived` (`archived → draft` geri alınabilir, kurallar hariç).
  İncelemesiz yayın yok. Şimdilik aynı admin hem inceleyip hem yayımlayabilir (dört göz kuralı sonra).
- Kural dışı içerik yerinde düzenlenir; reviewed/published içeriği düzenlemek onu tekrar **draft** yapar.
- Kurallar sürümlüdür (`ruleKey + version`); yayımlanmış/arşivlenmiş sürüm değişmez (DB trigger'ı da
  engeller). Yeni sürüm yayımlanınca önceki arşivlenir. Bir anahtar için en fazla 1 published + 1 açık sürüm.
- Kural yayımlamak için işlem ve kontrol yayımlanmış, koşul işlem parametreleriyle uyumlu olmalı;
  işlem yayımlamak için cihaz tipi yayımlanmış olmalı.
- Görünen alanlarında `PLACEHOLDER` geçen içerik yayımlanamaz (`placeholder_content`).
- Her içerik değişikliği `audit_log`'a yazılır (append-only; UPDATE/DELETE/TRUNCATE trigger ile yasak).
- `Rule.priority` yalnızca gösterim sırasıdır; sonucu en kötü bulgu belirler. Hiç kural eşleşmezse genel
  durum `not_evaluated` ("Değerlendirilemedi").

## Resmî mevzuat içeriği

- Kaynak PDF'ler repo dışında; `python3 scripts/mevzuat/extract.py <pdf-klasörü>` paketleri yeniden üretir.
  Metin birebir kalır; OCR düzeltmeleri yalnızca görüntüyle doğrulanmış olarak `ocr-corrections.json`'da.
- Maddeler kaynak sırasıyla (`sortOrder`); BİG tedbirlerinde `level` (1–3); mülga maddeler `repealed`.
- Telif nedeniyle KVKK Güvenlik Rehberi yalnızca başlık; ISO/PCI yalnızca bağlantı (bkz. DECISIONS).
- Kontrol–madde eşlemesi otomatik yapılmaz; alan uzmanı onaylı liste içe aktarılır.
- Toplu inceleme/yayın: admin mevzuat sayfası (`bulkTransitionArticles`), PLACEHOLDER maddeler yayımlanmaz.

## Kural motoru (Faz 2)

- `evaluate()` (`packages/rules-engine`) saf fonksiyondur: DB/saat/rastgelelik yok. Girdiyi
  `loadEngineSnapshot(db, operationId, { includeDrafts })` (`packages/content`) üretir; kısayol
  `evaluateOperation`. Son kullanıcı akışında `includeDrafts` kullanılmaz (yalnızca admin denemesi).
- Parametre hatasında değerlendirme yapılmaz (`invalid_params`). Girilmemiş değer, `exists/not_exists`
  dışındaki tüm karşılaştırmalarda yanlış döner; tip dönüşümü yok.
- Sonucu değiştiren her motor değişikliğinde `ENGINE_VERSION` artırılır ve determinizm testleri korunur.
- Admin denemesi: `/admin/kural-deneme` (GET formu, kayıt oluşturmaz).

## Kontrol sihirbazı (Faz 3)

- Başlangıç ekranı `/kontrol` tüm işlemleri cihaz başlıkları altında listeler (ayrı cihaz adımı yok).
- Sihirbaz `/kontrol/[cihaz]/[islem]/sonuc?p_…` GET ile; kayıt `saveCheckAction` sonucu sunucuda yeniden hesaplar.
- Son kullanıcı ekranları sade kalır: önce karar ve Yapın / Yapmayın / Kanıt, sonra maddeler; kural sürümü, motor
  sürümü gibi izlenebilirlik bilgisi silinmez, kapalı `Disclosure` bölümünde durur. Ortak parçalar: `Verdict`, `Disclosure`.
- Kontrol servisleri `packages/content/src/checks.ts` (yalnızca `TenantDb`); kayıt değişmez anlık görüntüdür.
- Kanıt dosyaları `EvidenceStorage` (lokal: `EVIDENCE_DIR`, varsayılan `apps/web/.data/evidence`); indirme
  `/api/kanit/[id]` (kurum üyeliği). Kurum/kullanıcı açma: `/admin/kurumlar` (`packages/content/src/orgs.ts`).
- `DEMO_CONTENT=1` → sonuç ekranlarında "Örnek içerik" uyarısı (demo/önizleme ortamı).
- GitHub Pages önizlemesi: `scripts/onizleme/` (demo veritabanıyla çalışan uygulamadan üretilir).

## Config taraması

- Akış: `/taramalar` yükleme + önceki taramalar → `/taramalar/[id]` sorular (VLAN amacı, arayüz bölgesi) → sonuç. Servis:
  `packages/content/src/scans.ts` (`createScan`, `completeScan`; yalnızca `TenantDb`).
- **Orijinal dosya hiçbir yere yazılmaz** (DB, disk, log, hata mesajı). Yalnızca maskeli kopya saklanır ve tarama
  maskeli metin üzerinde yapılır. Yeni gizli alan görülürse `mask.ts` + örnek config'e "GIZLI" değeri eklenir.
- Okuyucu ayarları mevcut işlem kodlarının parametrelerine çevirir (`SW_PORT_ENABLE`, `SW_MGMT_ACCESS`,
  `FW_MGMT_ACCESS`, `FW_POLICY_ADD`, `FW_LOG_CONFIG`); kararı `evaluate()` verir (`partial` ile). Bu kodlar değişmemeli.
- Kesin okunamayan ayar tahmin edilmez: `undetermined` ("Belirlenemedi"). Yalnızca belgelenmiş, sürümden bağımsız
  varsayılanlar kullanılır ve sonuçta belirtilir. Okuyucu değişirse `PARSER_VERSION` artırılır.
- PDF raporu: `/api/tarama/[id]/rapor` (`apps/web/src/server/scan-report.tsx`), yalnızca kayıtlı sonuçtan üretilir.
- Repoya gerçek cihaz config'i girmez; örnekler `packages/config-parser/src/samples`.

## Kod kuralları

- TypeScript strict (+ `noUncheckedIndexedAccess`). `any` yok; tip import'ları `import type`.
- İç paketler derlenmez; `exports` doğrudan `src/index.ts`'e işaret eder, Next `transpilePackages` ile derler.
- `rules-engine`, `config-parser` ve `shared` içinde `next`, `react`, `@prisma/*`, `@uyumkontrol/db` import'u ESLint ile yasak.
- Testler kaynak dosyanın yanında: `*.test.ts`. E2E: `apps/web/e2e/*.spec.ts`.
- DB entegrasyon testleri `DATABASE_URL_TEST` (adı `_test` ile biten DB) kullanır ve dosyalar sırayla
  çalışır (`--no-file-parallelism`); `resetDatabase` başka DB'de çalışmayı reddeder.
- Prisma 7'de `migrate dev` client üretmez: şema değişince `pnpm db:generate`.
- Kullanıcıya görünen metinler `messages/*.json`'da; anahtarlarda nokta kullanılmaz (next-intl iç içe
  yol sayar), ICU metinlerinde `{`/`<` kaçılmalı.
- Prisma 7: `prisma.config.ts` repo kökündeki `.env`'i yükler; client `src/generated/prisma`'ya üretilir
  (git'e girmez), Postgres'e `@prisma/adapter-pg` ile bağlanılır.
- Teknoloji kararlarının gerekçeleri: `docs/DECISIONS.md`.
