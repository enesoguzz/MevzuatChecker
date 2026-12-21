# Mevzuat aktarım raporu

`scripts/mevzuat/extract.py` tarafından üretilir; elle düzenlemeyin.
Tüm kayıtlar taslak (`draft`) olarak içe aktarılır ve alan uzmanınca incelenmelidir.

| Kod | Tür | Kayıt | Mülga | Uyarı |
|---|---|---:|---:|---:|
| KVKK | law | 36 | 0 | 3 |
| KVKK-REHBER | guide | 17 | 0 | 5 |
| KVKK-SILME | bylaw | 15 | 0 | 1 |
| KVKK-YURTDISI | bylaw | 19 | 0 | 0 |
| 5651 | law | 28 | 0 | 12 |
| 5651-USUL | bylaw | 24 | 0 | 0 |
| 5651-TOPLU | bylaw | 16 | 0 | 2 |
| 5651-FAALIYET | bylaw | 23 | 0 | 2 |
| 7545 | law | 23 | 0 | 0 |
| CBG-2019-12 | circular | 23 | 0 | 4 |
| BIG | guide | 660 | 0 | 19 |
| SOME-2013 | communique | 13 | 0 | 0 |
| CBG-2024-11 | circular | 1 | 0 | 3 |
| BDDK-BS | bylaw | 47 | 0 | 1 |
| TCMB-BS | communique | 35 | 0 | 2 |
| SPK-BS | communique | 35 | 0 | 2 |
| SEDDK-IC | bylaw | 59 | 0 | 1 |
| EPDK-SGYM | bylaw | 19 | 0 | 3 |
| 5809 | law | 80 | 2 | 4 |
| BTK-SBG | bylaw | 43 | 0 | 0 |
| SAGLIK-VERI | bylaw | 26 | 1 | 2 |
| ISO-27001 | standard | 0 | 0 | 0 |
| ISO-27002 | standard | 0 | 0 | 0 |
| PCI-DSS | standard | 0 | 0 | 0 |

## Uyarılar

### KVKK
- Dipnotlar (değişiklik geçmişi açıklamaları) ve dipnot işaretleri metne alınmadı; madde metinleri konsolide haliyle alındı.
- Madde Geçici 2: başlık bulunamadı ("Madde Geçici 2" kullanıldı)
- Madde Geçici 3: başlık bulunamadı ("Madde Geçici 3" kullanıldı)

### KVKK-REHBER
- Not: Rehberin kapak içi notuna göre içerik izin alınmadan kopyalanamaz/yayınlanamaz. Yalnızca bölüm başlıkları ve kaynak bağlantısı aktarıldı; metin için Kurumdan izin alınmalı.
- Yalnızca bölüm başlıkları aktarıldı (telif koruması); metinler PLACEHOLDER.
- Bölüm 5 (REHBER HAZIRLANIRKEN FAYDALANILAN KAYNAKLAR VE İNCELENMESİNİN UYGUN OLACAĞI DEĞERLENDİRİLEN DOKÜMANLAR) kaynakça olduğu için alınmadı
- Bölüm 4: alt bölümlerden önceki giriş metni ayrı kayıt olarak alındı
- Bölüm 4.1: tablo içeriği düz metne çevrildi; düzeni kontrol edilmeli
- Bölüm 4.2: tablo içeriği düz metne çevrildi; düzeni kontrol edilmeli

### KVKK-SILME
- Son maddeden sonraki ek bilgiler (RG değişiklik tablosu, ek bağlantıları, cetveller) alınmadı.

### 5651
- Dipnotlar (değişiklik geçmişi açıklamaları) ve dipnot işaretleri metne alınmadı; madde metinleri konsolide haliyle alındı.
- Madde Ek 1: başlık bulunamadı ("Madde Ek 1" kullanıldı)
- Madde Ek 2: başlık bulunamadı ("Madde Ek 2" kullanıldı)
- Madde Ek 3: başlık bulunamadı ("Madde Ek 3" kullanıldı)
- Madde Ek 4: başlık bulunamadı ("Madde Ek 4" kullanıldı)
- Madde Ek 5: başlık bulunamadı ("Madde Ek 5" kullanıldı)
- Madde Geçici 1: başlık bulunamadı ("Madde Geçici 1" kullanıldı)
- Madde Geçici 2: başlık bulunamadı ("Madde Geçici 2" kullanıldı)
- Madde Geçici 3: başlık bulunamadı ("Madde Geçici 3" kullanıldı)
- Madde Geçici 4: başlık bulunamadı ("Madde Geçici 4" kullanıldı)
- Madde Geçici 5: başlık bulunamadı ("Madde Geçici 5" kullanıldı)
- Madde Geçici 6: başlık bulunamadı ("Madde Geçici 6" kullanıldı)

### 5651-USUL
- Yayımlayan kurum doğrulanmalı (PLACEHOLDER).

### 5651-TOPLU
- Yayımlayan kurum doğrulanmalı (PLACEHOLDER).
- Belgenin ekleri PDF'te yok (kaynakta ayrı bağlantı); ekler alınmadı.
- Son maddeden sonraki ek bilgiler (RG değişiklik tablosu, ek bağlantıları, cetveller) alınmadı.

### 5651-FAALIYET
- Yayımlayan kurum doğrulanmalı (PLACEHOLDER).
- Belgenin ekleri PDF'te yok (kaynakta ayrı bağlantı); ekler alınmadı.
- Son maddeden sonraki ek bilgiler (RG değişiklik tablosu, ek bağlantıları, cetveller) alınmadı.

### CBG-2019-12
- Metin taranmış görüntüden OCR ile okundu; kaynak görüntüyle karşılaştırılmalı.
- OCR düzeltmesi (görüntüyle doğrulandı): 'kurumun Oo. kontrolünde' → 'kurumun kontrolünde'
- OCR düzeltmesi (görüntüyle doğrulandı): 'intemet değişim noktası' → 'internet değişim noktası'
- OCR düzeltmesi (görüntüyle doğrulandı): 'www.cbddo.gov.ir' → 'www.cbddo.gov.tr'

### BIG
- Tedbir 3.1.4.10: yalnızca atıf içeriyor (Bk. Tedbir No: 3.1.5.1)
- Tedbir 3.1.5.5: yalnızca atıf içeriyor (Bk. Tedbir No: 5.1.1.12)
- Tedbir 3.1.6.15: yalnızca atıf içeriyor (Bk. Tedbir No: 3.1.1.7)
- Tedbir 3.1.14.19: yalnızca atıf içeriyor (Bk. Tedbir No: 3.1.6.32)
- Tedbir 3.2.6.4: yalnızca atıf içeriyor (Bk. Tedbir No: 4.6.1.4)
- Tedbir 3.2.7.5: yalnızca atıf içeriyor (Bk. Tedbir No: 5.2.1.3)
- Tedbir 3.2.7.6: yalnızca atıf içeriyor (Bk. Tedbir No: 5.2.1.4)
- Tedbir 3.2.7.9: yalnızca atıf içeriyor (Bk. Tedbir No: 5.2.1.1)
- Tedbir 3.2.7.11: yalnızca atıf içeriyor (Bk. Tedbir No: 5.2.1.5)
- Tedbir 3.2.7.14: yalnızca atıf içeriyor (Bk. Tedbir No: 5.2.1.11)
- Tedbir 3.2.7.22: yalnızca atıf içeriyor (Bk. Tedbir No: 5.2.1.20)
- Tedbir 3.2.10.13: yalnızca atıf içeriyor (Bk. Tedbir No: 3.2.4.5)
- Tedbir 3.6.2.6: yalnızca atıf içeriyor (Bk. Tedbir No: 3.6.1.9)
- Tedbir 4.1.1.8: yalnızca atıf içeriyor (Bk. Tedbir No: 3.2.8.3)
- Tedbir 4.1.4.4: yalnızca atıf içeriyor (Bk. Tedbir No: 3.2.5.11)
- Tedbir 4.6.1.2: yalnızca atıf içeriyor (Bk. Tedbir No: 3.1.2.4)
- Tedbir 4.6.1.3: yalnızca atıf içeriyor (Bk. Tedbir No: 3.1.1.3)
- Tedbir 5.1.1.10: yalnızca atıf içeriyor (Bk. Tedbir No: 3.1.6.11)
- Tedbir 5.3.2.3: yalnızca atıf içeriyor (Bk. Tedbir No: 5.1.1.11)

### SOME-2013
- Yayımlayan kurum doğrulanmalı (PLACEHOLDER).
- Not: Yürürlük durumu doğrulanmalı: 7545 sayılı Siber Güvenlik Kanunu ve Siber Güvenlik Başkanlığının kuruluşu sonrası geçerliliği teyit edilmedi.

### CBG-2024-11
- Metin taranmış görüntüden OCR ile okundu; kaynak görüntüyle karşılaştırılmalı.
- OCR düzeltmesi (görüntüyle doğrulandı): 'resmi internet adresinde' → 'resmî internet adresinde'
- OCR düzeltmesi (görüntüyle doğrulandı): 'mezkür Strateji' → 'mezkûr Strateji'

### BDDK-BS
- Son maddeden sonraki ek bilgiler (RG değişiklik tablosu, ek bağlantıları, cetveller) alınmadı.

### TCMB-BS
- Belgenin ekleri PDF'te yok (kaynakta ayrı bağlantı); ekler alınmadı.
- Son maddeden sonraki ek bilgiler (RG değişiklik tablosu, ek bağlantıları, cetveller) alınmadı.

### SPK-BS
- Belgenin ekleri PDF'te yok (kaynakta ayrı bağlantı); ekler alınmadı.
- Son maddeden sonraki ek bilgiler (RG değişiklik tablosu, ek bağlantıları, cetveller) alınmadı.

### SEDDK-IC
- Son maddeden sonraki ek bilgiler (RG değişiklik tablosu, ek bağlantıları, cetveller) alınmadı.

### EPDK-SGYM
- Belgenin ekleri PDF'te yok (kaynakta ayrı bağlantı); ekler alınmadı.
- Madde 5: başlık bulunamadı ("Madde 5" kullanıldı)
- Son maddeden sonraki ek bilgiler (RG değişiklik tablosu, ek bağlantıları, cetveller) alınmadı.

### 5809
- Dipnotlar (değişiklik geçmişi açıklamaları) ve dipnot işaretleri metne alınmadı; madde metinleri konsolide haliyle alındı.
- Madde 50: başlık bulunamadı ("Madde 50" kullanıldı)
- Madde Ek 2: başlık bulunamadı ("Madde Ek 2" kullanıldı)
- Son maddeden sonraki ek bilgiler (RG değişiklik tablosu, ek bağlantıları, cetveller) alınmadı.

### SAGLIK-VERI
- Dipnotlar (değişiklik geçmişi açıklamaları) ve dipnot işaretleri metne alınmadı; madde metinleri konsolide haliyle alındı.
- Madde 12: başlık bulunamadı ("Madde 12" kullanıldı)
