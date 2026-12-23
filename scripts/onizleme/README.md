# Statik önizleme (GitHub Pages)

`build-pages.mjs`, çalışan uygulamanın sayfalarını dolaşıp JavaScript'siz, giriş ve kaydetmesi kapalı
bir kopya üretir. Çıktı `gh-pages` dalına gönderilir; uygulama kodundan ayrıdır. Parola veya gizli
anahtar çıktıya yazılmaz.

Önizleme demo veritabanıyla üretilir (örnek banka kurumu, ÖRNEK kurallar; bkz. `pnpm db:demo`):

```bash
pnpm db:demo   # DATABASE_URL_DEMO boş bir *_demo veritabanı olmalı
pnpm build && (cd apps/web && DATABASE_URL=$DATABASE_URL_DEMO DEMO_CONTENT=1 pnpm start) &
PREVIEW_EMAIL=… PREVIEW_PASSWORD=… node scripts/onizleme/build-pages.mjs \
  --out /tmp/pages --base /MevzuatChecker --app http://localhost:3000 \
  --next-static apps/web/.next/static [--test-catalog http://localhost:3100]
```

`--test-catalog`: test veritabanıyla çalışan ikinci bir sunucu; katalog "TEST VERİSİ" etiketiyle
ayrı bir sayfada gösterilir.

Sihirbazın parametre formlarındaki tüm seçenek kombinasyonları için sonuç sayfaları önceden üretilir
(`--max-combos`, varsayılan 400/işlem); önizlemeye eklenen küçük betik formu ilgili sonuç sayfasına yönlendirir.

Demo veritabanındaki örnek config taramaları da üretilir; PDF rapor ve maskeli kopya `dosyalar/` altına statik
dosya olarak yazılır. Dosya yükleme önizlemede kapalıdır.
