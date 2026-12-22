# Statik önizleme (GitHub Pages)

`build-pages.mjs`, çalışan uygulamanın sayfalarını dolaşıp JavaScript'siz, giriş ve kaydetmesi kapalı
bir kopya üretir. Çıktı `gh-pages` dalına gönderilir; uygulama kodundan ayrıdır. Parola veya gizli
anahtar çıktıya yazılmaz.

```bash
pnpm build && (cd apps/web && pnpm start) &
PREVIEW_EMAIL=… PREVIEW_PASSWORD=… node scripts/onizleme/build-pages.mjs \
  --out /tmp/pages --base /MevzuatChecker --app http://localhost:3000 \
  --next-static apps/web/.next/static [--test-catalog http://localhost:3100]
```

`--test-catalog`: test veritabanıyla çalışan ikinci bir sunucu; katalog "TEST VERİSİ" etiketiyle
ayrı bir sayfada gösterilir.
