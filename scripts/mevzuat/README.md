# Mevzuat aktarımı

Resmî kaynak PDF'lerinden `content/mevzuat/*.json` içe aktarma paketlerini üretir.

```bash
# Gereksinimler: poppler-utils (pdftotext, pdftoppm), tesseract-ocr + tesseract-ocr-tur, Python 3.10+, pdfplumber
python3 scripts/mevzuat/extract.py <pdf-klasörü>            # tümü + RAPOR.md
python3 scripts/mevzuat/extract.py <pdf-klasörü> content/mevzuat KVKK,BIG   # yalnızca seçilenler
```

- `sources.json`: belge listesi (kod, dosya, tür, yayımlayan, RG tarihi, kaynak URL, ayrıştırıcı).
  Yayımlayan kurumu kesin olmayanlar `PLACEHOLDER` bırakılır.
- Ayrıştırıcılar: `articles` ("MADDE n –" yapılı kanun/yönetmelik/tebliğ), `big` (BİG Rehberi tedbir
  tabloları), `kvkk_guide` (içindekilere göre bölümler), `circular` (taranmış genelge → OCR),
  `link_only` (lisanslı standartlar: yalnızca kayıt + bağlantı).
- `textPolicy: "titles_only"`: telif koruması olan belgelerde yalnızca bölüm başlıkları aktarılır.
- `ocr-corrections.json`: OCR hatalarının kaynak görüntüyle karşılaştırılarak doğrulanmış düzeltmeleri.
- Metin kaynaktaki haliyle alınır (yalnızca satır/sayfa kırılmaları, sayfa üst/alt bilgileri ve dipnotlar
  temizlenir). Her şey `draft` girer; `content/mevzuat/RAPOR.md` uzmanın bakması gerekenleri listeler.

Paketler `pnpm db:seed` ile yüklenir (bkz. `packages/content/src/seed/run.ts`).
