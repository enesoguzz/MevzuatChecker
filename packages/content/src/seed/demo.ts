import type { z } from "zod";
import type { importBundleSchema } from "@uyumkontrol/shared";
import { seedBundle } from "./bundle";

/**
 * ÖRNEK (DEMO) İÇERİK — yalnızca önizleme/demo veritabanı için (`pnpm db:demo`).
 *
 * ⚠️ Bu içerik alan uzmanı tarafından ONAYLANMAMIŞTIR. Amaç, son kullanıcı akışının gerçekçi bir
 * görünümünü sunmaktır:
 * - Kontrol–madde eşlemeleri, uzman onayı bekleyen "önerilen eşleme" belgesindeki satırlardan
 *   seçildi (resmî metinlerdeki madde numaralarıyla). Hukuki yükümlülük iddiası değildir.
 * - Yap / Yapma / Kanıt listeleri genel teknik iyi uygulama örnekleridir; mevzuat metni değildir.
 * - Bu dosya gerçek (üretim/geliştirme) veritabanına yüklenmez; demo betiği yalnızca adı `_demo`
 *   ile biten veritabanında çalışır ve arayüz her sonuç ekranında "Örnek içerik" uyarısı gösterir.
 */

type Bundle = z.input<typeof importBundleSchema>;
type RuleIn = Bundle["rules"] extends (infer R)[] | undefined ? R : never;

const DEMO_RATIONALE = "ÖRNEK kural — alan uzmanı onayı bekliyor.";

const CONTROL_DESCRIPTIONS: Record<string, string> = {
  "CTL-MGMT-ENCRYPTED":
    "Örnek açıklama: Cihaz yönetimi yalnızca HTTPS/SSH gibi şifreli protokollerle yapılır; HTTP ve Telnet kapatılır.",
  "CTL-MGMT-SOURCE":
    "Örnek açıklama: Yönetim arayüzlerine yalnızca yönetim ağından ve tanımlı kaynak adreslerden erişilir.",
  "CTL-LOG-CENTRAL":
    "Örnek açıklama: Güvenlik ve trafik logları merkezi log sistemine (SIEM/syslog) gönderilir.",
  "CTL-LOG-RETENTION":
    "Örnek açıklama: Log kayıtları kurum politikasında belirlenen süre saklanır.",
  "CTL-CHANGE-BACKUP":
    "Örnek açıklama: Değişiklikten önce yapılandırma yedeği alınır ve geri dönüş planı hazırlanır.",
  "CTL-NET-AUTH":
    "Örnek açıklama: Ağa bağlanan cihazlar 802.1X veya NAC ile kimlik doğrulamasından geçer.",
  "CTL-WIFI-ENCRYPTION":
    "Örnek açıklama: Kablosuz ağlarda güncel ve güçlü şifreleme/kimlik doğrulama yöntemleri kullanılır.",
  "CTL-SEGMENTATION":
    "Örnek açıklama: Kullanıcı, sunucu, misafir ve yönetim ağları birbirinden ayrılır; geçişler denetlenir.",
};

/** Önerilen eşleme belgesindeki (onay bekleyen) satırlar: [kontrol, mevzuat, madde no]. */
const MAPS: [string, string, string][] = [
  ["CTL-MGMT-ENCRYPTED", "BIG", "3.1.6.2"],
  ["CTL-MGMT-SOURCE", "BIG", "3.1.6.6"],
  ["CTL-MGMT-SOURCE", "BIG", "3.1.6.8"],
  ["CTL-LOG-CENTRAL", "BIG", "3.1.8.6"],
  ["CTL-LOG-CENTRAL", "BIG", "3.1.8.1"],
  ["CTL-LOG-CENTRAL", "BIG", "3.1.6.18"],
  ["CTL-LOG-CENTRAL", "BDDK-BS", "13"],
  ["CTL-LOG-RETENTION", "BIG", "3.1.8.1"],
  ["CTL-LOG-RETENTION", "BDDK-BS", "13"],
  ["CTL-CHANGE-BACKUP", "BIG", "3.1.13.1"],
  ["CTL-CHANGE-BACKUP", "BIG", "3.1.6.16"],
  ["CTL-CHANGE-BACKUP", "BDDK-BS", "24"],
  ["CTL-NET-AUTH", "BIG", "3.1.1.7"],
  ["CTL-NET-AUTH", "BIG", "3.1.12.7"],
  ["CTL-NET-AUTH", "BDDK-BS", "14"],
  ["CTL-WIFI-ENCRYPTION", "BIG", "3.1.6.34"],
  ["CTL-SEGMENTATION", "BIG", "3.1.6.10"],
  ["CTL-SEGMENTATION", "BIG", "3.1.6.6"],
  ["CTL-SEGMENTATION", "BDDK-BS", "14"],
];

/** Kural anahtarına göre örnek Yap / Yapma / Kanıt listeleri. */
const TEXTS: Record<string, [string[], string[], string[]]> = {
  "R-FW-MGMT-INSECURE": [
    ["Yönetim erişimini yalnızca HTTPS ve SSH ile açın.", "HTTP ve Telnet'i arayüzde kapatın."],
    ["Yönetim için şifresiz protokol (HTTP, Telnet) açmayın."],
    ["Arayüzün allowaccess ayarının ekran görüntüsü veya yapılandırma çıktısı."],
  ],
  "R-FW-MGMT-WAN-OPEN": [
    [
      "Yönetim erişimini WAN yerine yönetim ağı veya VPN üzerinden verin.",
      "Zorunluysa trusted host ile kaynak IP'leri sınırlayın.",
    ],
    ["Yönetim arayüzünü internete kaynak kısıtlaması olmadan açmayın."],
    ["Trusted host listesi.", "Değişiklik onayı (ticket)."],
  ],
  "R-FW-MGMT-WAN-RESTRICTED": [
    ["Kaynak listesini dönemsel olarak gözden geçirin.", "Çok faktörlü kimlik doğrulama kullanın."],
    ["Geniş IP blokları (ör. /8) tanımlamayın."],
    ["Trusted host listesi ve gözden geçirme kaydı."],
  ],
  "R-FW-POLICY-NOLOG": [
    ["Kural için trafik loglamayı açın ve loglar merkezi sisteme gitsin."],
    ["Loglaması kapalı izin kuralı eklemeyin."],
    ["Kuralın log ayarını gösteren yapılandırma çıktısı."],
  ],
  "R-FW-POLICY-ANY-FROM-WAN": [
    ["Servisi gereken port/protokollerle sınırlayın.", "Hedefi tek adres veya grupla daraltın."],
    ["WAN'dan içeriye ALL/ANY servisli kural yazmayın."],
    ["Kural tanımı ve iş gerekçesi (ticket)."],
  ],
  "R-FW-POLICY-LOGGED": [
    [
      "Kural açıklamasına değişiklik kaydını (ticket) yazın.",
      "Kuralı dönemsel gözden geçirmeye ekleyin.",
    ],
    [],
    ["Kural tanımı ve log ayarı çıktısı."],
  ],
  "R-FW-LOG-NO-REMOTE": [
    ["Logları merkezi syslog/SIEM sistemine iletin."],
    ["Logları yalnızca cihaz üzerinde tutmayın."],
    ["Syslog yapılandırması ve SIEM'de log görüldüğüne dair ekran görüntüsü."],
  ],
  "R-FW-LOG-CI": [
    ["Saklama süresini kurum politikasına göre yapılandırın."],
    ["Saklama süresini politikadan kısa tutmayın."],
    ["Saklama ayarı ve politika referansı."],
  ],
  "R-FW-FW-NO-BACKUP": [
    ["Yükseltmeden önce yapılandırma yedeği alın.", "Geri dönüş planını hazırlayın."],
    ["Yedeksiz firmware yükseltmesi yapmayın."],
    ["Yedek dosyasının adı/tarihi ve geri dönüş planı."],
  ],
  "R-SW-PORT-NAC-OK": [
    ["Portu 802.1X/NAC politikasıyla canlıya alın.", "Port açıklamasını (description) girin."],
    [],
    ["Port yapılandırması (show run interface) çıktısı."],
  ],
  "R-SW-PORT-NO-NAC": [
    [
      "Mümkünse portta 802.1X/NAC'i etkinleştirin.",
      "Etkinleştirilemiyorsa istisnayı gerekçesiyle onaylatın.",
      "Port security ile izinli MAC sayısını sınırlayın.",
    ],
    ["Kimlik doğrulamasız portu süresiz açık bırakmayın."],
    ["İstisna onayı (ticket).", "Port yapılandırması çıktısı."],
  ],
  "R-SW-PORT-OPEN": [
    [
      "Portta 802.1X/NAC'i etkinleştirin.",
      "Olmuyorsa en az port security (MAC sınırlama) açın.",
      "Kullanılmayan portları kapalı (shutdown) tutun.",
    ],
    ["Kimlik doğrulaması ve MAC sınırlaması olmadan portu canlıya almayın."],
    ["Port yapılandırması çıktısı.", "Değişiklik onayı (ticket)."],
  ],
  "R-SW-PORT-TRUNK-ALL": [
    [
      "Trunk'ta yalnızca gereken VLAN'lara izin verin (allowed vlan listesi).",
      "Native VLAN'ı kullanılmayan bir VLAN yapın.",
    ],
    ["Trunk'ta 'allowed vlan all' bırakmayın."],
    ["Trunk yapılandırması (switchport trunk allowed vlan) çıktısı."],
  ],
  "R-SW-PORT-TRUNK-PRUNED": [
    ["İzinli VLAN listesini değişiklik kaydına yazın."],
    [],
    ["Trunk yapılandırması çıktısı."],
  ],
  "R-SW-PORT-GUEST": [
    [
      "Misafir VLAN'ının kurum ağına erişimini firewall'da engelleyin.",
      "Misafir trafiğini yalnızca internete çıkarın.",
    ],
    ["Misafir VLAN'ını kurumsal VLAN'larla aynı yönlendirme alanında bırakmayın."],
    ["Misafir VLAN'ı ile iç ağ arasındaki erişim kuralları."],
  ],
  "R-SW-PORT-MGMT-VLAN": [
    [
      "Kullanıcı portunu yönetim VLAN'ına bağlamayın; doğru VLAN'ı seçin.",
      "Zorunluysa yalnızca yönetim istasyonuna ve MAC sınırlamasıyla açın.",
    ],
    ["Yönetim VLAN'ına access port üzerinden genel erişim vermeyin."],
    ["Bağlanan cihazın kaydı ve onay (ticket)."],
  ],
  "R-SW-MGMT-INSECURE": [
    ["Switch yönetimini yalnızca SSH/HTTPS ile yapın.", "Telnet ve HTTP'yi kapatın."],
    ["Telnet veya HTTP ile yönetim açmayın."],
    ["Yönetim protokolü yapılandırması çıktısı."],
  ],
  "R-AP-SSID-OPEN-CORP": [
    ["Kurumsal SSID'de WPA2/WPA3-Enterprise kullanın."],
    ["Kurumsal ağı şifresiz (açık) yayınlamayın."],
    ["SSID güvenlik ayarlarının ekran görüntüsü."],
  ],
  "R-AP-SSID-GUEST": [
    ["Misafir SSID'sini ayrı VLAN'a alın ve kurum ağından izole edin."],
    ["Misafir SSID'sini kurumsal VLAN'a bağlamayın."],
    ["SSID–VLAN eşlemesi ve izolasyon kuralları."],
  ],
  "R-AP-MGMT-INSECURE": [
    ["AP yönetimini yalnızca HTTPS/SSH ile yapın."],
    ["HTTP veya Telnet ile yönetim açmayın."],
    ["Yönetim ayarlarının ekran görüntüsü."],
  ],
  "R-AP-FW-NO-BACKUP": [
    ["Yükseltmeden önce yapılandırma yedeği alın."],
    ["Yedeksiz yükseltme yapmayın."],
    ["Yedek dosyası bilgisi."],
  ],
};

const eq = (key: string, value: string | boolean) => ({
  field: `params.${key}`,
  op: "eq" as const,
  value,
});

/** Switch port açma işlemi için örnek kurallar (temel seed'deki tek kuralın yerine). */
const SWITCH_PORT_RULES: Omit<RuleIn, "mustDo" | "mustNotDo" | "evidenceRequired">[] = [
  {
    ruleKey: "R-SW-PORT-NAC-OK",
    operationCode: "SW_PORT_ENABLE",
    controlCode: "CTL-NET-AUTH",
    conditions: { all: [eq("port_mode", "access"), eq("nac_8021x", true)] },
    outcome: "compliant",
    priority: 5,
  },
  {
    ruleKey: "R-SW-PORT-NO-NAC",
    operationCode: "SW_PORT_ENABLE",
    controlCode: "CTL-NET-AUTH",
    conditions: {
      all: [eq("port_mode", "access"), eq("nac_8021x", false), eq("port_security", true)],
    },
    outcome: "conditional",
    priority: 5,
  },
  {
    ruleKey: "R-SW-PORT-OPEN",
    operationCode: "SW_PORT_ENABLE",
    controlCode: "CTL-NET-AUTH",
    conditions: {
      all: [eq("port_mode", "access"), eq("nac_8021x", false), eq("port_security", false)],
    },
    outcome: "risky",
    priority: 10,
  },
  {
    ruleKey: "R-SW-PORT-TRUNK-ALL",
    operationCode: "SW_PORT_ENABLE",
    controlCode: "CTL-SEGMENTATION",
    conditions: { all: [eq("port_mode", "trunk"), eq("trunk_allowed_all", true)] },
    outcome: "risky",
    priority: 8,
  },
  {
    ruleKey: "R-SW-PORT-TRUNK-PRUNED",
    operationCode: "SW_PORT_ENABLE",
    controlCode: "CTL-SEGMENTATION",
    conditions: { all: [eq("port_mode", "trunk"), eq("trunk_allowed_all", false)] },
    outcome: "compliant",
    priority: 3,
  },
  {
    ruleKey: "R-SW-PORT-GUEST",
    operationCode: "SW_PORT_ENABLE",
    controlCode: "CTL-SEGMENTATION",
    conditions: eq("vlan_purpose", "guest"),
    outcome: "conditional",
    priority: 4,
  },
  {
    ruleKey: "R-SW-PORT-MGMT-VLAN",
    operationCode: "SW_PORT_ENABLE",
    controlCode: "CTL-MGMT-SOURCE",
    conditions: { all: [eq("port_mode", "access"), eq("vlan_purpose", "management")] },
    outcome: "non_compliant",
    priority: 9,
  },
];

function withTexts<T extends { ruleKey: string }>(r: T) {
  const texts = TEXTS[r.ruleKey];
  if (!texts) throw new Error(`Örnek metin yok: ${r.ruleKey}`);
  return {
    ...r,
    mustDo: texts[0],
    mustNotDo: texts[1],
    evidenceRequired: texts[2],
    rationale: DEMO_RATIONALE,
  };
}

export const demoBundle = {
  ...seedBundle,
  controls: seedBundle.controls.map((c) => ({
    ...c,
    description: CONTROL_DESCRIPTIONS[c.code] ?? c.description,
  })),
  controlArticleMaps: MAPS.map(([controlCode, regulationCode, articleNumber]) => ({
    controlCode,
    regulationCode,
    articleNumber,
  })),
  rules: [
    ...seedBundle.rules.filter((r) => r.operationCode !== "SW_PORT_ENABLE").map(withTexts),
    ...SWITCH_PORT_RULES.map(withTexts),
    withTexts({
      ruleKey: "R-FW-POLICY-LOGGED",
      operationCode: "FW_POLICY_ADD",
      controlCode: "CTL-LOG-CENTRAL",
      conditions: { all: [eq("logging", "all"), eq("service_any", false)] },
      outcome: "compliant" as const,
      priority: 1,
    }),
  ],
} satisfies Bundle;

/** Demo kurumunda yayımlanan mevzuatlar (örnek kurum: bankacılık sektörü). */
export const DEMO_REGULATIONS = ["BIG", "BDDK-BS"] as const;

export const DEMO_ORG = {
  name: "Örnek Banka A.Ş. (demo)",
  slug: "ornek-banka-demo",
  profile: {
    sector: "Bankacılık",
    isCriticalInfrastructure: true,
    criticalInfrastructureSector: "Bankacılık ve finans",
    processesPersonalData: true,
    regulations: [...DEMO_REGULATIONS],
  },
};
