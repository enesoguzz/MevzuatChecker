# Toplu içe aktarma (CSV / JSON)

Admin panel → **İçe aktar** (`/admin/ice-aktar`). Önce **Önizle** ile kuru çalıştırma yapın; hata yoksa
**İçe aktar** ile uygulayın.

## Kurallar

- Kayıtlar **doğal anahtarla** eşleşir: `code` (mevzuat, kontrol, cihaz tipi, üretici, işlem),
  `regulationCode + number` (madde), `operationCode + key` (parametre), `ruleKey` (kural).
- Yeni kayıtlar **draft** girer. Değişen kayıtların incelemesi sıfırlanır (tekrar draft).
  Yayımlanmış bir kural değiştiyse **yeni sürüm** (draft) açılır; eski sürüm yayında kalır.
- Değişmeyen kayıtlara dokunulmaz (yayımlanmış içerik yayında kalır). Aynı dosyayı tekrar yüklemek güvenlidir.
- **Hepsi ya da hiçbiri:** tek bir hata varsa hiçbir değişiklik yazılmaz; hatalar satır satır listelenir.
- Eşlemeler ve parametreler yalnızca eklenir/güncellenir; dosyada olmayan mevcut kayıtlar silinmez.
- Mevzuat içeriğini bilmiyorsanız `PLACEHOLDER` yazın. Uydurma madde numarası/metin girmeyin.

## JSON paketi

Tüm varlıklar tek dosyada; her anahtar isteğe bağlıdır. Yükleme sırası sabittir (mevzuat → maddeler →
kontroller → eşlemeler → cihaz tipleri → üreticiler → işlemler → parametreler → kurallar), bu yüzden aynı
paket içinde birbirine referans veren kayıtlar sorunsuz yüklenir.

```json
{
  "regulations": [{ "code": "BIG", "name": "…", "issuer": "…", "license": "CC BY 4.0" }],
  "articles": [{ "regulationCode": "BIG", "number": "PLACEHOLDER-1", "title": "…", "body": "…" }],
  "controls": [{ "code": "CTL-X", "title": "…", "description": "…", "category": "…" }],
  "controlArticleMaps": [
    { "controlCode": "CTL-X", "regulationCode": "BIG", "articleNumber": "PLACEHOLDER-1" }
  ],
  "deviceTypes": [{ "code": "FIREWALL", "name": "Firewall" }],
  "vendors": [{ "code": "FORTINET", "name": "Fortinet" }],
  "operations": [
    { "code": "FW_X", "deviceTypeCode": "FIREWALL", "vendorCode": "FORTINET", "name": "…" }
  ],
  "parameters": [
    {
      "operationCode": "FW_X",
      "key": "source",
      "label": "Kaynak",
      "type": "enum",
      "options": [{ "value": "wan", "label": "WAN" }],
      "required": true,
      "order": 1
    }
  ],
  "rules": [
    {
      "ruleKey": "R-X",
      "operationCode": "FW_X",
      "controlCode": "CTL-X",
      "conditions": { "field": "params.source", "op": "eq", "value": "wan" },
      "outcome": "risky",
      "mustDo": ["…"],
      "mustNotDo": [],
      "evidenceRequired": [],
      "priority": 0
    }
  ]
}
```

Tam örnek: `packages/content/src/seed/bundle.ts` (seed verisi aynı içe aktarma yolunu kullanır).

## CSV

Her varlık için ayrı dosya; ilk satır başlık. Şablonlar: [`csv/`](csv/). UTF-8 (BOM'lu olabilir).

| Varlık             | Sütunlar                                                                                                    |
| ------------------ | ----------------------------------------------------------------------------------------------------------- |
| regulations        | `code,name,issuer,version,effectiveDate,sourceUrl,license,attribution`                                      |
| articles           | `regulationCode,number,title,body,summary,sourceUrl`                                                        |
| controls           | `code,title,description,category`                                                                           |
| controlArticleMaps | `controlCode,regulationCode,articleNumber`                                                                  |
| deviceTypes        | `code,name`                                                                                                 |
| vendors            | `code,name`                                                                                                 |
| operations         | `code,deviceTypeCode,vendorCode,name,description`                                                           |
| parameters         | `operationCode,key,label,type,options,required,order,helpText`                                              |
| rules              | `ruleKey,operationCode,controlCode,conditions,outcome,mustDo,mustNotDo,evidenceRequired,priority,rationale` |

- Liste sütunları (`mustDo`, `mustNotDo`, `evidenceRequired`, `options`) `|` ile ayrılır.
- `options`: `deger:Etiket|deger2:Etiket 2` (yalnızca `enum` / `multi_enum`).
- `type`: `enum`, `multi_enum`, `bool`, `number`, `text`.
- `required`: `evet/hayır` ya da `true/false` (boş = evet).
- `effectiveDate`: `YYYY-AA-GG`.
- `outcome`: `compliant`, `conditional`, `risky`, `non_compliant`.
- `conditions`: JSON (CSV içinde çift tırnaklar `""` ile kaçılır). Boş = koşulsuz (`{"all": []}`).

## Koşul dili

Alanlar: `params.<anahtar>` (işlem parametresi) ve `org.<alan>` (kurum profili: `sector`,
`isCriticalInfrastructure`, `processesPersonalData`, `regulations`).

| Operatör                                                      | Alan tipi                   |
| ------------------------------------------------------------- | --------------------------- |
| `eq`, `neq`                                                   | enum, text, bool, number    |
| `in`, `nin` (liste değer)                                     | enum, text, number          |
| `contains`, `not_contains`                                    | multi_enum, org.regulations |
| `contains_any`, `contains_all`, `contains_none` (liste değer) | multi_enum, org.regulations |
| `gt`, `gte`, `lt`, `lte`                                      | number                      |
| `exists`, `not_exists`                                        | hepsi                       |

Birleştirme: `{"all": [...]}`, `{"any": [...]}`, `{"not": {...}}`. Koşullar kayıt ve yayın sırasında işlemin
parametre şemasına göre doğrulanır (bilinmeyen alan, tipe uymayan operatör, listede olmayan seçenek reddedilir).
