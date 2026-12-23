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
- [x] CI yeşil (PR #2)

Sonraki faz için notlar:

- Faz 2 motoru `getPublishedRulesForOperation` çıktısını ve `conditions` dilini kullanacak.
- Seed içeriğinin gerçek mevzuat içeriğiyle doldurulması ve doğrulanması alan uzmanında.

## Faz 2 — Kural motoru ✅ (2026-12-15)

Yapılanlar:

- `packages/rules-engine`: saf, deterministik `evaluate()` — koşul değerlendirici (tüm operatörler),
  parametre doğrulama/normalizasyon, kurumun mevzuatına göre madde filtresi, en kötü sonuç kazanır,
  eşleşme yoksa `not_evaluated`, izlenebilir kural sürümleri ve motor sürümü
- `packages/content`: `loadEngineSnapshot` / `evaluateOperation` (varsayılan yalnızca yayımlanmış içerik;
  admin denemesi için taslak modu)
- Admin "Kural deneme" ekranı (`/admin/kural-deneme`): işlem + parametreler + örnek kurum profili, taslak
  kuralları dahil etme seçeneği; genel durum, bulgular (madde, yapılacak/yapılmayacak, kanıt), kapsam dışı
  kalan kurallar, değerlendirilen sürümler

Kabul kriterleri:

- [x] Motor girdisi `{ orgProfile, operation, params }`, çıktısı `{ overallStatus, findings[], ruleVersions }`
- [x] En kötü sonuç kazanır (Uygun Değil > Riskli > Koşullu Uygun > Uygun); eşleşme yoksa Değerlendirilemedi
- [x] Yalnızca kurumun mevzuatlarının maddeleri; maddesiz kalan bulgu düşer
- [x] ≥30 birim testi: koşul kombinasyonları dahil 52 test (`packages/rules-engine`)
- [x] Aynı girdi → aynı çıktı testi (100 tekrar + karıştırılmış girdi sırası + girdiyi değiştirmeme)
- [x] Yükleyici entegrasyon testleri (5) ve e2e: `rule-trial.spec.ts`
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test` (121 test), `pnpm build`, `pnpm test:e2e` (6 test) lokalde yeşil
- [x] CI yeşil (PR #3)

Sonraki faz için notlar:

- Faz 3 kontrol akışı `evaluateOperation` (yayın modu) kullanacak; sonuç anlık görüntüsü + `ruleVersions`
  - `engineVersion` kontrol kaydına yazılacak.
- Bulguların UI'da kontrol bazında gruplanması Faz 3 son kullanıcı ekranında.

## Ara iş — Resmî mevzuatın içe aktarılması (2026-12-21)

Yapılanlar:

- Şema: `Regulation.kind/gazetteDate/sourceSha256/notes`, `RegulationArticle.sortOrder/level/repealed`
- `scripts/mevzuat/`: 21 resmî PDF'ten çıkarım (madde, BİG tedbiri, rehber bölümü, OCR'lı genelge) →
  `content/mevzuat/*.json` (24 mevzuat, 1242 madde/tedbir/bölüm) + `RAPOR.md` (uzman kontrolü için uyarılar)
- `pnpm db:seed` resmî paketleri yükler, örnek PLACEHOLDER maddeleri siler; hepsi `draft`
- Admin mevzuat sayfası: toplu inceleme/yayımlama, seviye ve mülga gösterimi; form alanları
- Motor: maddeler kaynak sırasına göre (`ENGINE_VERSION` 1.1.0)

Bekleyen (alan uzmanı):

- [ ] Önerilen kontrol–madde eşlemelerinin onayı → onaylananların içe aktarımı
- [ ] `RAPOR.md` uyarılarının gözden geçirilmesi, maddelerin incelenip yayımlanması
- [ ] KVKK Kişisel Veri Güvenliği Rehberi tam metni için izin; SOME Tebliği yürürlük durumu;
      `PLACEHOLDER` yayımlayan kurumlar

### Uçtan uca simülasyon (2026-12-21)

Resmî içerikle admin akışı baştan sona denendi (BİG toplu inceleme/yayın 660 madde ≈1 sn, kontrol eşleme,
işlem/kural yayını, kural deneme, katalog). Bulunan ve düzeltilenler:

- [x] PLACEHOLDER metinli kontrol/kural/işlem yayımlanabiliyordu → engellendi, hangi alanın doldurulacağı
      gösteriliyor (unit + e2e test)
- [x] Cihaz tipi taslakken işlem yayımlanabiliyordu → engellendi
- [x] Yayın tarihi "Yayımla: …" diye görünüyordu → "İncelendi: … · Yayımlandı: …"
- [x] Kontrol eşleme sayfası 1242 onay kutusunu açık listeliyordu → mevzuat başına katlanır grup, seçili
      sayısı ve seçilenlerin özeti
- [x] Silme ve toplu yayın onaysızdı → onay soruluyor
- [x] E2E testleri geliştirme veritabanına kalıcı kayıt bırakıyordu → ayrı E2E veritabanı
- [x] Ek/geçici madde başlıkları "Madde Ek 1" idi → "Ek Madde 1"

## Faz 3 — Yönlendirmeli kontrol sihirbazı (2026-12-22, devam ediyor)

Alan uzmanının "bir IT çalışanı gözüyle switch'te port açmayı seçip hangi mevzuatta hangi maddelerin
ilgilendiğini ve olumlu/olumsuz değerlendirmeyi görsün" isteğiyle başlatıldı.

- [x] Sihirbaz: `/kontrol` cihaz tipi → işlem → parametreler (dinamik form) → sonuç (yalnızca yayımlanmış içerik)
- [x] Sonuç ekranı: renkli genel durum, kontrol edilen değişiklik özeti, birleştirilmiş Yap / Yapma / Kanıt
      listeleri, mevzuat bazında madde listesi (kaynak linki, BİG seviyesi, madde metni, madde bazında en kötü
      sonuç), kontrol bazında bulgu kartları, kural sürümü, son içerik güncellemesi, atıf ve sorumluluk notu
- [x] Kayıt (`ComplianceCheck`, ticket no alanı): sonuç sunucuda yeniden hesaplanır, değişmez anlık görüntü
- [x] Uygulandı / iptal işareti (geri alınamaz), metin ve bağlantı kanıtı, kurum denetim kaydı
- [x] Geçmiş: arama (işlem, ticket, kişi), sonuç/durum/cihaz tipi/tarih filtresi
- [x] Kabul e2e: giriş → switch işlemi → sonuç → kaydet → kanıt → uygulandı → geçmişte arama
- [x] Demo veritabanı (`pnpm db:demo`): örnek banka kurumu, ÖRNEK kurallar ve önerilen (onaysız) eşlemeler;
      GitHub Pages önizlemesi bu veritabanından, tüm seçenek kombinasyonlarının sonuçlarıyla üretilir

- [x] Admin "Kurumlar": kurum açma, profil (sektör, kritik altyapı, kişisel veri, tabi mevzuat), kullanıcı
      ekleme (yeni hesap geçici parolayla / mevcut hesap), rol değiştirme, çıkarma; kurum denetim kaydı
      (alan uzmanı kararı 2026-12-22: admin ekranı + dosya kanıtı)
- [x] Dosya kanıtı: en fazla 10 MB, uzantı listesi, SHA-256; yalnızca aynı kurumun üyeleri indirebilir (ek olarak)
- [x] Testler: 134 birim/entegrasyon, 8 e2e (kurum/kullanıcı açma ve dosya kanıtı dahil)

Açık:

- [ ] Canlı ortam için kanıt dosyalarının bulut deposu (Vercel'e yayında; arayüz hazır)

## Config taraması — Cisco IOS/IOS-XE ve FortiGate (2026-12-23)

- [x] `packages/config-parser`: iki üretici için okuyucu ve gizli değer maskeleme
- [x] Motor: kısmi bilgiyle değerlendirme ("Belirlenemedi")
- [x] `ConfigScan` tablosu (kurum kapsamlı, yalnızca maskeli kopya), denetim kaydı
- [x] Ekranlar: tarama listesi, yükleme, VLAN/arayüz soruları, satır ve madde bağlantılı sonuç, maskeli kopya indirme
- [x] PDF rapor: özet, eksikler ve yapılması gerekenler, elle kontrol edilecekler, değerlendirilmeyenler
- [x] Kabul: bulgular doğru satıra bağlanıyor; aynı dosya + cevap aynı sonucu veriyor; gizli değerler kayıtta ve
      ekranda yok; başka kurum taramayı göremiyor (195 birim/entegrasyon, 9 e2e test)

Açık:

- [ ] Zayıf SNMP community, NTP, parola saklama biçimi ve varsayılan yönetici hesabı için kurallar (alan uzmanı)
- [ ] Gerçek cihaz config'leriyle deneme (repoya girmeden)

## Arayüz sadeleştirme (2026-12-23)

- [x] Tek başlangıç ekranı, kısa sonuç ekranı, tek sayfalı config tarama, sade geçmiş ve kayıt detayı
- [x] Telefon genişliğinde (390 px) yatay taşma yok
- [ ] Alan uzmanı onayı ve GitHub Pages önizlemesinin güncellenmesi
