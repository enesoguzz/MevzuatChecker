/** Desteklenen config biçimleri. */
export const CONFIG_VENDORS = ["cisco_ios", "fortios"] as const;
export type ConfigVendor = (typeof CONFIG_VENDORS)[number];

/** Kullanıcının cevapladığı sorular ve seçenekleri (işlem parametrelerindeki değerlerle aynı). */
export const VLAN_PURPOSES = ["user", "server", "guest", "management"] as const;
export const INTERFACE_ZONES = ["internal", "dmz", "wan"] as const;

export type FactValue = string | boolean | string[];

/** Bir ayarın neden kesin okunamadığı (arayüzde i18n ile gösterilir). */
export type UnknownReason =
  | "not_shown"
  | "open_mode"
  | "incomplete_nac"
  | "unresolved_template"
  | "dynamic_mode"
  | "local_in_policy"
  | "any_interface"
  | "not_answered"
  | "not_in_config";

export type TargetKind = "device" | "port" | "interface" | "policy";

/** Değeri kullanıcının cevabına bağlı parametre (ör. VLAN 10 → kullanıcı ağı). */
export interface QuestionRef {
  param: string;
  /** Soru kimlikleri (`vlan:10`, `if:root/port1`). Birden fazlaysa her biri ayrı değerlendirilir. */
  questionIds: string[];
}

/** Config'deki tek bir hedefin (port, arayüz, kural, cihaz) bir işlemin parametrelerine karşılığı. */
export interface ConfigFact {
  operationCode: string;
  target: { kind: TargetKind; name: string; detail: string | null };
  /** Hedefin başladığı satır (1'den başlar); cihaz geneli hedefte ilk ilgili satır ya da null. */
  line: number | null;
  /** Kesin okunan değerler. */
  params: Record<string, FactValue>;
  /** Kesin okunamayan parametreler. Liste: çoklu seçimde olası değerler. */
  unknown: Record<string, { reason: UnknownReason; maybe?: string[] }>;
  notApplicable: string[];
  /** Config'de yazmayan, belgelenmiş varsayılandan gelen parametreler. */
  defaults: string[];
  questions: QuestionRef[];
  /** Değerlerin okunduğu satır numaraları. */
  lines: number[];
}

export interface ConfigQuestion {
  id: string;
  kind: "vlan" | "interface";
  name: string;
  detail: string | null;
  /** Config'de açıkça yazan değer (ör. FortiGate `set role wan`); kullanıcı değiştirebilir. */
  suggested: string | null;
  usedBy: number;
}

export type SkipReason =
  "shutdown" | "routed" | "channel_member" | "disabled" | "deny_policy" | "no_management";

export interface SkippedTarget {
  kind: TargetKind;
  name: string;
  reason: SkipReason;
  line: number;
}

export interface ParsedConfig {
  parserVersion: string;
  vendor: ConfigVendor;
  hostname: string | null;
  osVersion: string | null;
  lineCount: number;
  facts: ConfigFact[];
  questions: ConfigQuestion[];
  skipped: SkippedTarget[];
  /** Okunan ama değerlendirilmeyen bölümler (kullanıcıya açıkça gösterilir). */
  ignoredSections: { name: string; count: number; line: number }[];
}

export type ConfigErrorCode =
  "empty" | "binary" | "encrypted_backup" | "unsupported_platform" | "unknown_vendor" | "malformed";

/** Mesajda asla config içeriği bulunmaz; loglara güvenle yazılabilir. */
export class ConfigError extends Error {
  override name = "ConfigError";
  constructor(readonly code: ConfigErrorCode) {
    super(code);
  }
}
