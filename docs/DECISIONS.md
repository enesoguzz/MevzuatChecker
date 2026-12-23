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

## 2026-12-15 — Faz 2

- **Motor sözleşmesi:** `evaluate({ orgProfile, operation, params, rules, contentUpdatedAt })` saf
  fonksiyon; DB okumaz, saat okumaz, rastgelelik yok. Girdi kural görüntüleri (`RuleSnapshot`) dışarıda
  (`packages/content` → `loadEngineSnapshot`) üretilir. Sonuçta `engineVersion` (şimdilik `1.1.0`) ve
  değerlendirilen tüm kural sürümleri (`ruleVersions`, eşleşen ya da eşleşmeyen) bulunur: aynı girdi +
  aynı sürümler → aynı çıktı ve kontrol kaydında izlenebilirlik.
- **Eksik değer semantiği:** girilmemiş isteğe bağlı parametre koşulda "yok" sayılır; `exists/not_exists`
  dışındaki her karşılaştırma yanlış döner (`neq`, `nin`, `not_contains`, `contains_none` dahil). Böylece
  eksik bilgi hiçbir kuralı kendiliğinden tetiklemez; uzman açıkça `not_exists` yazabilir. Tip dönüşümü yok
  (`"1"` ≠ `1`).
- **Parametre doğrulaması motorda:** tanımsız anahtar, zorunlu eksik, yanlış tip, geçersiz seçenek →
  değerlendirme yapılmaz, `invalid_params` + hata listesi döner (sessizce yanlış sonuç üretmemek için).
  Normalizasyon: boş isteğe bağlı değerler atılır, çoklu seçimler tekil + sıralı, metin kırpılır.
- **Mevzuat filtresi:** bulgu yalnızca kurumun mevzuatlarına ait maddeleri gösterir; hiç madde kalmazsa
  bulgu düşer ve `excluded` listesinde (`no_applicable_articles`) görünür, genel durumu etkilemez.
- **Sıralama:** bulgular `priority` azalan → ciddiyet azalan → `ruleKey` → sürüm; maddeler mevzuat kodu +
  madde numarası. Girdi sırası sonucu etkilemez (karıştırma testi).
- **Aynı anahtardan iki sürüm** girdide olursa `invalid_snapshot` (yükleyici bunu engeller).
- **Kural deneme ekranı** (`/admin/kural-deneme`) GET formu: istemci JS'i yok, URL paylaşılabilir, kayıt
  oluşturmaz. "Taslakları dahil et" modunda arşivlenmemiş tüm içerik ve her anahtarın en yeni sürümü
  kullanılır; varsayılan yalnızca yayımlanmış içerik (son kullanıcı akışıyla aynı yükleyici).
- **`contentUpdatedAt`:** yayın modunda zincirdeki içeriklerin en son `publishedAt`'i, taslak modunda
  en son `updatedAt`'i.

## 2026-12-21 — Resmî mevzuatın içe aktarılması

- **Çıkarım hattı CI dışında:** `scripts/mevzuat/extract.py` (pdftotext + pdfplumber + tesseract) resmî
  PDF'lerden `content/mevzuat/<KOD>.json` paketlerini üretir; paketler repoya girer, `pnpm db:seed` bunları
  içe aktarır. Uygulamanın Python/OCR bağımlılığı yoktur. Kaynak PDF'lerin SHA-256'sı kayda yazılır.
- **Metin birebir:** madde metni değiştirilmez; yalnızca tekrarlayan üst/alt bilgi, sayfa numarası ve dipnotlar
  (yazı boyutu gövdeden küçük karakterler) atılır, satır kırılımları paragrafa birleştirilir. Taranmış
  genelgelerde OCR düzeltmeleri yalnızca sayfa görüntüsüyle doğrulanıp `ocr-corrections.json`'a yazılanlardır.
- **Kayıt birimi:** kanun/yönetmelik/tebliğde madde (Ek/Geçici dahil, mülga maddeler `repealed`); BİG
  Rehberi'nde her tedbir (seviye `level`); genelge ve rehberlerde bölüm/başlık. Kaynak sırası `sortOrder`;
  motor maddeleri metinsel numaraya göre değil `sortOrder`'a göre sıralar (`ENGINE_VERSION` 1.1.0).
- **Telif:** resmî metinler (kanun, yönetmelik, tebliğ, genelge) tam metin; BİG Rehberi CC BY 4.0 (atıf
  kayıtta); KVKK Kişisel Veri Güvenliği Rehberi "tüm hakları saklıdır" ibaresi taşıdığı için yalnızca
  başlıklar, gövde `PLACEHOLDER` (izin teyidi alan uzmanında). ISO 27001/27002 ve PCI DSS yalnızca bağlantı.
- **Belirsiz bilgi:** yayımlayan kurumu metinden kesin okunamayanlar `PLACEHOLDER (… doğrulanmalı)`;
  2013 SOME Tebliği "yürürlük durumu doğrulanmalı" notuyla.
- **Durum:** tüm içerik `draft` girer. Admin mevzuat sayfasında mevzuat başına toplu "incelendi" ve
  "yayımla" vardır (`bulkTransitionArticles`); başlığı/metni `PLACEHOLDER` ile başlayan maddeler yayımlanmaz,
  her madde için ayrı denetim kaydı yazılır.
- **Eşleme:** kontrol–madde eşlemesi otomatik yapılmaz; öneri listesi alan uzmanının onayından sonra içe
  aktarılır. Örnek seed'deki PLACEHOLDER maddeler (hiç yayımlanmamışsa) seed sırasında silinir.

## 2026-12-21 — Uçtan uca simülasyon sonrası düzeltmeler

- **PLACEHOLDER yayımlanamaz:** herhangi bir içerik `published`'a geçerken son kullanıcıya görünen
  alanlarında (mevzuat adı/kurum/atıf, madde no/başlık/metin/özet, kontrol başlık/açıklama/kategori,
  cihaz tipi adı, işlem adı/açıklaması ve parametreleri, kural listeleri/gerekçesi) `PLACEHOLDER` geçiyorsa
  `placeholder_content` hatası verilir. Simülasyonda örnek kontrol ve kuralın PLACEHOLDER metinle
  yayımlanabildiği görüldü. Toplu madde yayını aynı denetimi kullanır (önceden yalnızca "ile başlayan").
- **İşlem yayını cihaz tipine bağlı:** cihaz tipi yayımlanmamışsa işlem yayımlanamaz (katalog zaten
  göstermiyordu; yarım yayın önlenir).
- **E2E ayrı veritabanında:** `DATABASE_URL_E2E` tanımlıysa Playwright sunucuyu 3100 portunda o
  veritabanıyla başlatır; test kayıtları (silinemeyen yayımlanmış kurallar, denetim kaydı) geliştirme
  veritabanına karışmaz. CI'da tanımsız → `DATABASE_URL`.
- **Silme ve toplu yayın onayı:** taslak silme ve toplu yayın tarayıcı onayı ister.
- Başlığı olmayan ek/geçici maddeler kaynaktaki adla etiketlenir ("Ek Madde 1", "Geçici Madde 2").

## 2026-12-22 — Codespaces ile önizleme

- Alan uzmanının bilgisayarına Docker kurmadan deneyebilmesi için GitHub Codespaces yapılandırması
  (`.devcontainer/`): Node 24 imajı + docker-in-docker, mevcut `docker-compose` aynen kullanılır.
  `setup.sh` `.env`'i oluşturur, `BETTER_AUTH_URL`'i Codespace adresine ayarlar, rastgele
  `BETTER_AUTH_SECRET` üretir, migration + seed çalıştırır.
- Yönlendirilmiş portta tarayıcının host'u ile sunucunun host'u farklıdır; Next Server Action CSRF
  denetimi ve geliştirme sunucusu kaynak kısıtı girişi bozuyordu (lokalde host değiştiren vekil ile
  yeniden üretildi). `BETTER_AUTH_URL` localhost değilse host'u `allowedOrigins`/`allowedDevOrigins`'e eklenir.
- Seed yöneticisinin parolası repoda olduğundan port private kalır.

## 2026-12-22 — Faz 3 kontrol sihirbazı

- Sihirbaz GET formlarıyla çalışır (paylaşılabilir URL, istemci JS'i gerektirmez); kayıt sunucu aksiyonudur ve
  sonucu yayımlanmış içerikle **sunucuda yeniden hesaplar** (istemciden sonuç alınmaz).
- `ComplianceCheck.result` motor çıktısının yanında gösterim bilgilerini (işlem/cihaz adı, parametre etiketleri,
  atıflar, kurum profili) de saklar (`schemaVersion: 1`); içerik sonradan değişse de kayıt aynı görünür. Madde
  metni ise gösterimde güncel yayımlanmış halinden okunur.
- `reference` (ticket/değişiklik no) alanı eklendi. Uygulandı/iptal geri alınamaz; `auditor` rolü yazamaz.
- Kontrol servisleri `packages/content/src/checks.ts` içinde, yalnızca `TenantDb` alır. Kullanıcının üyeliğini
  bulmak (kurum kimliği henüz yokken) tenantDb dışındaki tek sorgudur (`apps/web/src/server/org.ts`).
- Birden çok üyelikte şimdilik en eski kurum kullanılır (kurum seçici Faz 5).
- Demo içeriği (`packages/content/src/seed/demo.ts`) yalnızca adı `_demo` ile biten veritabanına yüklenir;
  arayüz `DEMO_CONTENT=1` iken her sonuçta "Örnek içerik" uyarısı gösterir. Gerçek seed değişmedi (PLACEHOLDER).
- `SW_PORT_ENABLE` taksonomisi genişletildi (VLAN amacı, trunk'ta tüm VLAN'lar); teknik içeriktir, hukuki iddia yok.

## 2026-12-22 — Kurum yönetimi ve dosya kanıtı (Faz 3)

- Alan uzmanı kararı: kurum/kullanıcı açma Faz 5'e kadar admin panelden; kanıt olarak dosya Faz 3'te.
- Kurum servisi `packages/content/src/orgs.ts`: Organization doğrudan, profil/üyelik/denetim kaydı `tenantDb` ile.
  Kayıtlı e-posta eklenirse mevcut hesap kuruma bağlanır, parolası değişmez; yeni hesap en az 12 karakterlik
  geçici parolayla açılır (parola sıfırlama/davet e-postası Faz 5).
- Dosya kanıtı: 10 MB, uzantı allowlist'i (görüntü, pdf, metin/config, csv, json, zip, docx, xlsx); MIME türü
  uzantıdan belirlenir (tarayıcının bildirdiğine güvenilmez); SHA-256 saklanır. Dosya adı anahtara girmez
  (`<orgId>/<checkId>/<uuid>`). İndirme `/api/kanit/[id]`: kurum üyeliği, `attachment`, `nosniff`, sandbox CSP.
- Depo arayüzü `EvidenceStorage`; şimdilik lokal disk (`EVIDENCE_DIR`). Vercel'in dosya sistemi kalıcı olmadığından
  yayına alırken S3 uyumlu (ya da Vercel Blob) uygulaması eklenecek. Server Action gövde sınırı 11 MB.

## 2026-12-23 — Config taraması (Cisco IOS, FortiGate)

- **Saklama (alan uzmanı kararı):** yalnızca parola, anahtar, sertifika ve SNMP community değerleri maskelenmiş kopya
  saklanır; IP adresleri ve kullanıcı adları görünür kalır. Orijinal yalnızca istek süresince bellektedir.
- **Özet maskeli kopyanın:** orijinalin SHA-256'sı tutulmaz; maskeli kopyayla birlikte kısa parolaların deneme
  yoluyla bulunmasına yardım ederdi. (Planda dosya özeti yazıyordu; bu nedenle değiştirildi.)
- **Maskeleme kalıp tabanlıdır:** şüphede maskeler, ancak bilinmeyen bir alandaki ya da serbest metindeki her gizli
  değeri yakalayacağı garanti edilemez. Kullanıcı maskeli kopyayı indirip denetleyebilir.
- **Karar mevcut motorda:** okuyucu yalnızca ayarları işlem parametrelerine çevirir. Motora kısmi bilgi desteği
  eklendi (`partial`, `ENGINE_VERSION` 1.2.0, üç değerli mantık): bilinmeyen parametreye bağlı kural `undetermined`
  olur ve daha kötü sonuç ihtimali varken genel durum "Uygun" denmez. Tam girdili sonuçlar değişmedi.
- **Varsayılanlar:** yalnızca belgelenmiş ve sürümden bağımsız olanlar kullanılır (trunk'ta tüm VLAN'lar, port
  security ve port-control kapalı, access VLAN 1, FortiOS `logtraffic utm`). VTY `transport input` ve `ip http server`
  varsayılanı sürüme bağlı olduğundan belirsiz sayılır.
- **802.1X:** `authentication open` ya da `access-session closed` olmayan port kimlik doğrulamadan önce erişim verir;
  "etkin" değil "belirlenemedi" sayılır. Trusted host yalnızca tüm yöneticilerde varsa kısıt kabul edilir.
- **Trunk portta VLAN amacı sorulmaz** (`notApplicable`); port-channel üyeleri Port-channel üzerinden değerlendirilir.
- **Eksik dosya reddedilir** (kapanmayan blok/tırnak/banner): kısmi sonuç yanıltıcı olur. NX-OS, IOS XR ve ASA
  şimdilik desteklenmez. Dosya sınırı 5 MB.

## 2026-12-23 — Tarama raporu (PDF)

- Alan uzmanı kararı: rapor PDF olarak iner. Sunucuda `@react-pdf/renderer` ile üretilir (tarayıcı gerektirmez, Vercel'de
  çalışır); Türkçe karakterler için DejaVu fontu `dejavu-fonts-ttf` paketinden okunur.
- Rapor kaydedilmez, her indirmede kayıtlı `StoredScanResult`'tan üretilir; yeniden değerlendirme yapmaz. Ekranla aynı
  gruplamayı (`components/scan/summary.ts`) kullanır. Bulgu başına ilk 20 yerin config satırları, kalanların adı yazılır.

## 2026-12-23 — Son kullanıcı arayüzünün sadeleştirilmesi

- Alan uzmanı isteği: arayüz karmaşık, kolay bir arayüze geçilsin. Kapsam son kullanıcı ekranlarıdır; admin panelinin
  akışı değişmedi (yalnızca ortak buton rengi mavi oldu).
- Cihaz ve işlem seçimi tek ekranda; dört adımlı ilerleme çubuğu kaldırıldı. Kuralı olmayan işlem listenin sonunda ve
  "Kuralları henüz hazır değil" notuyla görünür, çünkü sonucu her zaman "Değerlendirilemedi" olur.
- Sonuç ekranı: karar → Yapın / Yapmayın / Kanıt → kaydet → dayanak maddeler. Kontrol bazında bulgular, cevaplar ve sürüm
  bilgileri "Teknik ayrıntılar" altında kapalı gelir; hiçbir izlenebilirlik bilgisi çıkarılmadı.
- Tarama sonucu: bulgular açılır satırlar, en kötüsü açık gelir. Belirlenemeyen ve sonuca dahil olmayan ayarların başlığı
  her zaman görünür; bulgu yoksa belirlenemeyenler açık gelir ("sorun yok" izlenimi vermemek için).
- Yükleme formu ile önceki taramalar tek sayfada. Eski adresler (`/kontrol/[cihaz]`, `/taramalar/yeni`) yönlendirilir.
- Karar mantığı, kayıt biçimi ve veritabanı değişmedi.
