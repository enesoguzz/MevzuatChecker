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

## 2026-12-15 — Faz 1

Ürün kararları (alan uzmanı onayı, 2026-12-15):

- Hiç kural eşleşmezse genel durum **"Değerlendirilemedi / kapsam dışı"** (`not_evaluated`); asla "Uygun" değil.
- Sonuç sırası (kötüden iyiye): Uygun Değil > Riskli > Koşullu Uygun > Uygun.
- `Rule.priority` **yalnızca gösterim sırası**; tüm eşleşen kurallar listelenir, genel durumu en kötü sonuç belirler.
- Bulgularda yalnızca kurumun tabi olduğu mevzuatın maddeleri gösterilir; hiç maddesi kalmayan kural düşer (Faz 2).
- Kurum profilinde 5651 rolü alanı şimdilik yok.
- KVKK ve BİG madde metinleri tam metin olarak saklanabilir.
- Barındırma tercihi Vercel. (Not: veritabanı da yurt dışında olacağından veri aktarımı alan uzmanınca
  değerlendirilecek; mimari taşınabilir tutuluyor.)
- Giriş Faz 1'e alındı (e-posta + parola, platform admini). Davet, kayıt, SSO, kurum rolleri Faz 5'te.
- Dört göz kuralı şimdilik yok: aynı admin inceleyip yayımlayabilir; kimin ne yaptığı kayıt altında.

Teknik kararlar:

- **Durum modeli:** `ContentStatus = draft | reviewed | published | archived`. Geçişler
  `packages/shared/src/review-status.ts` içinde tek yerde tanımlı.
- **Sürümleme:** Yalnızca kurallar satır-başına-sürüm (değişmez). Diğer içerik yerinde düzenlenir ve
  düzenleme incelemeyi sıfırlar (draft). Gerekçe: sonucu belirleyen kurallar; geçmiş kontroller sonuç
  anlık görüntüsü + kural sürüm id'leri tuttuğu için diğer içeriğin yerinde değişmesi geçmişi bozmaz.
  Bedel: yayımlanmış bir işlem düzenlenince yeniden yayımlanana kadar katalogdan çıkar.
- **Bütünlük DB'de de korunur:** kısmi unique index (anahtar başına 1 published, 1 açık sürüm), yayımlanmış
  kural içeriğini değiştirmeyi engelleyen trigger, append-only `audit_log` trigger'ları.
- **Ayrı değişiklik geçmişi tablosu yok:** içerik değişiklikleri `audit_log`'a (orgId = null) önce/sonra
  anlık görüntüsüyle yazılır.
- **Eşleme ve parametreler kendi durumlarını taşımaz;** değişiklikleri sahibi olan kontrolün/işlemin
  incelemesini sıfırlar. Görünürlük zincirle belirlenir (madde + mevzuat, işlem + cihaz tipi, kural + kontrol).
- **Koşul dili** `packages/shared/src/conditions.ts`: `all/any/not` + `eq, neq, in, nin, contains,
not_contains, contains_any, contains_all, contains_none, gt, gte, lt, lte, exists, not_exists`. Kayıtta,
  içe aktarmada ve yayında işlemin parametre şemasına göre doğrulanır. Değerlendirici Faz 2'de.
- **Parametre tipi `multi_enum`** eklendi (ör. yönetim protokolleri çoklu seçim).
- **Tenant katmanı:** `tenantDb(prisma, orgId)` Prisma extension'ı; kurum modellerine orgId'yi zorla ekler,
  başka kuruma yazmayı/taşımayı reddeder, içerik modellerini salt okunur yapar, auth tablolarını kapatır.
  Prisma tipleri `orgId`'yi zorunlu tuttuğu için çağıran `db.orgId` verir; katman eşleştiğini doğrular.
- **`packages/content`** paketi: içerik servisleri DB'ye bağlı olduğu için `shared`/`rules-engine`'den ayrı;
  web uygulaması ve seed betiği aynı servisleri kullanır (seed = içe aktarma paketi).
- **İçe aktarma:** doğal anahtarla upsert, değişmeyen kayda dokunmaz (idempotent), hepsi-ya-da-hiçbiri,
  önizleme aynı transaction'ı çalıştırıp geri alır. CSV ayrıştırma `papaparse` (yalnızca web); CSV → nesne
  dönüşümü saf fonksiyon (`shared`). Eşlemeler/parametreler içe aktarmada silinmez.
- **Better Auth:** Prisma adapter, kendi `User/Session/Account/Verification` tabloları; `User.platformRole`
  ek alanı. Kayıt kapalı; admin `pnpm db:seed` (Better Auth `hashPassword` ile) oluşturulur. Oturum 8 saat.
  Kurum/üyelik tabloları bizim (Better Auth organization eklentisi Faz 5'te değerlendirilecek).
- **Yetkisiz kullanıcı** admin panelinde 404 görür (panelin varlığı gizlenir); oturum yoksa `/giris`.
- **Formlar:** server actions + `useActionState`; ek form kütüphanesi yok. Doğrulama servislerde zod ile.
- **Bilinen borç:** zod/koşul/içe aktarma doğrulama mesajları (alan bazlı ayrıntılar) şimdilik
  `shared` içinde Türkçe metin; UI üst düzey hata mesajları i18n'de. İngilizce arayüz gelince taşınacak.
- **Test DB izolasyonu:** entegrasyon testleri sırayla çalışır; CI'da ayrı `uyumkontrol_test` DB'si.
