import type { z } from "zod";
import type { importBundleSchema } from "@uyumkontrol/shared";

/**
 * Örnek seed içeriği (Faz 1).
 *
 * ⚠️ MEVZUAT İÇERİĞİ UYDURULMAZ. Madde numaraları, madde metinleri, kural sonuçları ve
 * yapılacak/yapılmayacak/kanıt listeleri PLACEHOLDER'dır; kontrol ↔ madde eşlemeleri ve kural
 * koşulları yalnızca veri yapısını göstermek içindir. Her şey `draft` olarak yüklenir ve alan
 * uzmanı tarafından doldurulup doğrulanmadan yayımlanmamalıdır.
 *
 * Cihaz tipi / işlem / parametre taksonomisi teknik içeriktir (hukuki iddia içermez).
 */

const P = "PLACEHOLDER";
const RATIONALE =
  "PLACEHOLDER — örnek kural yapısı; sonuç ve listeler alan uzmanınca doğrulanacak.";

const opt = (...values: [string, string][]) => values.map(([value, label]) => ({ value, label }));
const MGMT_PROTOCOLS = opt(
  ["https", "HTTPS"],
  ["ssh", "SSH"],
  ["http", "HTTP"],
  ["telnet", "Telnet"],
  ["snmp", "SNMP"],
  ["ping", "Ping"],
);
const ZONES = opt(["internal", "İç ağ (LAN)"], ["dmz", "DMZ"], ["wan", "İnternet (WAN)"]);

const rule = (
  ruleKey: string,
  operationCode: string,
  controlCode: string,
  conditions: unknown,
  outcome: "compliant" | "conditional" | "risky" | "non_compliant",
  priority = 0,
) => ({
  ruleKey,
  operationCode,
  controlCode,
  conditions,
  outcome,
  mustDo: [`${P}: yapılması gerekenler`],
  mustNotDo: [`${P}: yapılmaması gerekenler`],
  evidenceRequired: [`${P}: saklanması gereken kanıtlar`],
  priority,
  rationale: RATIONALE,
});

export const seedBundle = {
  regulations: [
    {
      code: "BIG",
      name: "Bilgi ve İletişim Güvenliği Rehberi",
      issuer: "Siber Güvenlik Başkanlığı",
      version: P,
      sourceUrl: P,
      license: "CC BY 4.0",
      attribution: `${P}: CC BY 4.0 atıf metni`,
    },
    {
      code: "KVKK",
      name: "KVKK – Kişisel veri güvenliğine ilişkin teknik tedbirler",
      issuer: P,
      version: P,
      sourceUrl: P,
    },
    { code: "5651", name: "5651 sayılı Kanun", issuer: P, version: P, sourceUrl: P },
  ],
  articles: ["BIG", "KVKK", "5651"].flatMap((regulationCode) =>
    [1, 2].map((n) => ({
      regulationCode,
      number: `${P}-${n}`,
      title: P,
      body: `${P}: madde metni alan uzmanı tarafından girilecek.`,
    })),
  ),
  controls: [
    [
      "CTL-MGMT-ENCRYPTED",
      "Cihaz yönetim erişimi yalnızca şifreli protokollerle yapılmalı",
      "Erişim",
    ],
    ["CTL-MGMT-SOURCE", "Yönetim erişimi yetkili kaynaklarla sınırlandırılmalı", "Erişim"],
    ["CTL-LOG-CENTRAL", "Güvenlik ve trafik logları merkezi bir sisteme iletilmeli", "Loglama"],
    ["CTL-LOG-RETENTION", "Log kayıtları belirlenen süre boyunca saklanmalı", "Loglama"],
    ["CTL-CHANGE-BACKUP", "Değişiklik öncesi yapılandırma yedeği alınmalı", "Değişiklik yönetimi"],
    ["CTL-NET-AUTH", "Ağ erişiminde kimlik doğrulama uygulanmalı", "Ağ güvenliği"],
    ["CTL-WIFI-ENCRYPTION", "Kablosuz ağlarda güçlü şifreleme kullanılmalı", "Ağ güvenliği"],
    ["CTL-SEGMENTATION", "Misafir ve kurumsal ağlar birbirinden ayrılmalı", "Ağ güvenliği"],
  ].map(([code, title, category]) => ({
    code: code!,
    title: title!,
    category: category!,
    description: `${P}: kontrol açıklaması alan uzmanı tarafından doğrulanacak.`,
  })),
  controlArticleMaps: [
    ["CTL-MGMT-ENCRYPTED", "BIG"],
    ["CTL-MGMT-ENCRYPTED", "KVKK"],
    ["CTL-MGMT-SOURCE", "BIG"],
    ["CTL-LOG-CENTRAL", "BIG"],
    ["CTL-LOG-CENTRAL", "5651"],
    ["CTL-LOG-RETENTION", "5651"],
    ["CTL-CHANGE-BACKUP", "BIG"],
    ["CTL-NET-AUTH", "BIG"],
    ["CTL-WIFI-ENCRYPTION", "BIG"],
    ["CTL-SEGMENTATION", "BIG"],
  ].map(([controlCode, regulationCode]) => ({
    controlCode: controlCode!,
    regulationCode: regulationCode!,
    articleNumber: `${P}-1`,
  })),
  deviceTypes: [
    { code: "FIREWALL", name: "Firewall" },
    { code: "SWITCH", name: "Switch" },
    { code: "ACCESS_POINT", name: "Access Point" },
  ],
  vendors: [{ code: "FORTINET", name: "Fortinet" }],
  operations: [
    ["FW_MGMT_ACCESS", "FIREWALL", "Yönetim erişimi açma"],
    ["FW_POLICY_ADD", "FIREWALL", "Firewall kuralı ekleme"],
    ["FW_LOG_CONFIG", "FIREWALL", "Log yapılandırması değiştirme"],
    ["FW_FIRMWARE_UPGRADE", "FIREWALL", "Firmware yükseltme"],
    ["SW_PORT_ENABLE", "SWITCH", "Port canlıya alma"],
    ["SW_MGMT_ACCESS", "SWITCH", "Yönetim erişimi açma"],
    ["SW_VLAN_ADD", "SWITCH", "VLAN ekleme"],
    ["AP_SSID_ADD", "ACCESS_POINT", "SSID ekleme"],
    ["AP_MGMT_ACCESS", "ACCESS_POINT", "Yönetim erişimi açma"],
    ["AP_FIRMWARE_UPGRADE", "ACCESS_POINT", "Firmware yükseltme"],
  ].map(([code, deviceTypeCode, name]) => ({
    code: code!,
    deviceTypeCode: deviceTypeCode!,
    vendorCode: "FORTINET",
    name: name!,
  })),
  parameters: [
    // Firewall
    {
      operationCode: "FW_MGMT_ACCESS",
      key: "interface_zone",
      label: "Arayüz bölgesi",
      type: "enum",
      options: ZONES,
      order: 1,
    },
    {
      operationCode: "FW_MGMT_ACCESS",
      key: "mgmt_protocols",
      label: "Yönetim protokolleri",
      type: "multi_enum",
      options: MGMT_PROTOCOLS,
      order: 2,
    },
    {
      operationCode: "FW_MGMT_ACCESS",
      key: "restricted_source",
      label: "Kaynak IP kısıtlaması (trusted host) var mı?",
      type: "bool",
      order: 3,
    },
    {
      operationCode: "FW_POLICY_ADD",
      key: "source_zone",
      label: "Kaynak bölge",
      type: "enum",
      options: ZONES,
      order: 1,
    },
    {
      operationCode: "FW_POLICY_ADD",
      key: "destination_zone",
      label: "Hedef bölge",
      type: "enum",
      options: ZONES,
      order: 2,
    },
    {
      operationCode: "FW_POLICY_ADD",
      key: "service_any",
      label: "Servis 'ALL/ANY' mı?",
      type: "bool",
      order: 3,
    },
    {
      operationCode: "FW_POLICY_ADD",
      key: "logging",
      label: "Trafik loglama",
      type: "enum",
      options: opt(
        ["disabled", "Kapalı"],
        ["utm", "Yalnızca güvenlik olayları"],
        ["all", "Tüm oturumlar"],
      ),
      order: 4,
    },
    {
      operationCode: "FW_LOG_CONFIG",
      key: "remote_syslog",
      label: "Uzak syslog/merkezi log sunucusu",
      type: "bool",
      order: 1,
    },
    {
      operationCode: "FW_LOG_CONFIG",
      key: "log_retention_days",
      label: "Log saklama süresi (gün)",
      type: "number",
      order: 2,
      required: false,
    },
    {
      operationCode: "FW_FIRMWARE_UPGRADE",
      key: "has_backup",
      label: "Yapılandırma yedeği alındı mı?",
      type: "bool",
      order: 1,
    },
    {
      operationCode: "FW_FIRMWARE_UPGRADE",
      key: "maintenance_window",
      label: "Bakım penceresinde mi?",
      type: "bool",
      order: 2,
    },
    // Switch
    {
      operationCode: "SW_PORT_ENABLE",
      key: "port_mode",
      label: "Port modu",
      type: "enum",
      options: opt(["access", "Access"], ["trunk", "Trunk"]),
      order: 1,
    },
    {
      operationCode: "SW_PORT_ENABLE",
      key: "nac_8021x",
      label: "802.1X / NAC etkin mi?",
      type: "bool",
      order: 2,
    },
    {
      operationCode: "SW_PORT_ENABLE",
      key: "port_security",
      label: "Port security (MAC sınırlama) etkin mi?",
      type: "bool",
      order: 3,
    },
    {
      operationCode: "SW_MGMT_ACCESS",
      key: "mgmt_protocols",
      label: "Yönetim protokolleri",
      type: "multi_enum",
      options: MGMT_PROTOCOLS,
      order: 1,
    },
    {
      operationCode: "SW_VLAN_ADD",
      key: "vlan_purpose",
      label: "VLAN amacı",
      type: "enum",
      options: opt(
        ["user", "Kullanıcı"],
        ["server", "Sunucu"],
        ["guest", "Misafir"],
        ["management", "Yönetim"],
      ),
      order: 1,
    },
    // Access Point
    {
      operationCode: "AP_SSID_ADD",
      key: "network_type",
      label: "Ağ tipi",
      type: "enum",
      options: opt(["corporate", "Kurumsal"], ["guest", "Misafir"]),
      order: 1,
    },
    {
      operationCode: "AP_SSID_ADD",
      key: "security_mode",
      label: "Güvenlik modu",
      type: "enum",
      options: opt(
        ["open", "Açık (şifresiz)"],
        ["wpa2_personal", "WPA2-Personal"],
        ["wpa2_enterprise", "WPA2-Enterprise"],
        ["wpa3_personal", "WPA3-Personal"],
        ["wpa3_enterprise", "WPA3-Enterprise"],
      ),
      order: 2,
    },
    {
      operationCode: "AP_SSID_ADD",
      key: "captive_portal",
      label: "Captive portal var mı?",
      type: "bool",
      order: 3,
    },
    {
      operationCode: "AP_MGMT_ACCESS",
      key: "mgmt_protocols",
      label: "Yönetim protokolleri",
      type: "multi_enum",
      options: MGMT_PROTOCOLS,
      order: 1,
    },
    {
      operationCode: "AP_FIRMWARE_UPGRADE",
      key: "has_backup",
      label: "Yapılandırma yedeği alındı mı?",
      type: "bool",
      order: 1,
    },
  ],
  rules: [
    rule(
      "R-FW-MGMT-INSECURE",
      "FW_MGMT_ACCESS",
      "CTL-MGMT-ENCRYPTED",
      { field: "params.mgmt_protocols", op: "contains_any", value: ["http", "telnet"] },
      "non_compliant",
      10,
    ),
    rule(
      "R-FW-MGMT-WAN-OPEN",
      "FW_MGMT_ACCESS",
      "CTL-MGMT-SOURCE",
      {
        all: [
          { field: "params.interface_zone", op: "eq", value: "wan" },
          { field: "params.restricted_source", op: "eq", value: false },
        ],
      },
      "risky",
      5,
    ),
    rule(
      "R-FW-MGMT-WAN-RESTRICTED",
      "FW_MGMT_ACCESS",
      "CTL-MGMT-SOURCE",
      {
        all: [
          { field: "params.interface_zone", op: "eq", value: "wan" },
          { field: "params.restricted_source", op: "eq", value: true },
        ],
      },
      "conditional",
      5,
    ),
    rule(
      "R-FW-POLICY-NOLOG",
      "FW_POLICY_ADD",
      "CTL-LOG-CENTRAL",
      { field: "params.logging", op: "eq", value: "disabled" },
      "risky",
    ),
    rule(
      "R-FW-POLICY-ANY-FROM-WAN",
      "FW_POLICY_ADD",
      "CTL-SEGMENTATION",
      {
        all: [
          { field: "params.source_zone", op: "eq", value: "wan" },
          { field: "params.service_any", op: "eq", value: true },
        ],
      },
      "non_compliant",
      10,
    ),
    rule(
      "R-FW-LOG-NO-REMOTE",
      "FW_LOG_CONFIG",
      "CTL-LOG-CENTRAL",
      { field: "params.remote_syslog", op: "eq", value: false },
      "non_compliant",
    ),
    rule(
      "R-FW-LOG-CI",
      "FW_LOG_CONFIG",
      "CTL-LOG-RETENTION",
      { field: "org.isCriticalInfrastructure", op: "eq", value: true },
      "conditional",
    ),
    rule(
      "R-FW-FW-NO-BACKUP",
      "FW_FIRMWARE_UPGRADE",
      "CTL-CHANGE-BACKUP",
      { field: "params.has_backup", op: "eq", value: false },
      "risky",
    ),
    rule(
      "R-SW-PORT-NO-NAC",
      "SW_PORT_ENABLE",
      "CTL-NET-AUTH",
      {
        all: [
          { field: "params.port_mode", op: "eq", value: "access" },
          { field: "params.nac_8021x", op: "eq", value: false },
        ],
      },
      "conditional",
    ),
    rule(
      "R-SW-MGMT-INSECURE",
      "SW_MGMT_ACCESS",
      "CTL-MGMT-ENCRYPTED",
      { field: "params.mgmt_protocols", op: "contains_any", value: ["http", "telnet"] },
      "non_compliant",
      10,
    ),
    rule(
      "R-AP-SSID-OPEN-CORP",
      "AP_SSID_ADD",
      "CTL-WIFI-ENCRYPTION",
      {
        all: [
          { field: "params.network_type", op: "eq", value: "corporate" },
          { field: "params.security_mode", op: "eq", value: "open" },
        ],
      },
      "non_compliant",
      10,
    ),
    rule(
      "R-AP-SSID-GUEST",
      "AP_SSID_ADD",
      "CTL-SEGMENTATION",
      { field: "params.network_type", op: "eq", value: "guest" },
      "conditional",
    ),
    rule(
      "R-AP-MGMT-INSECURE",
      "AP_MGMT_ACCESS",
      "CTL-MGMT-ENCRYPTED",
      { field: "params.mgmt_protocols", op: "contains_any", value: ["http", "telnet"] },
      "non_compliant",
      10,
    ),
    rule(
      "R-AP-FW-NO-BACKUP",
      "AP_FIRMWARE_UPGRADE",
      "CTL-CHANGE-BACKUP",
      { field: "params.has_backup", op: "eq", value: false },
      "risky",
    ),
  ],
} satisfies z.input<typeof importBundleSchema>;
