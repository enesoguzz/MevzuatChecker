import "server-only";
import { getPublishedCatalog } from "@uyumkontrol/content";
import { getPrisma } from "@uyumkontrol/db";
import { cache } from "react";

/** Sihirbaz kataloğu: YALNIZCA yayımlanmış cihaz tipi ve işlemler. */
export const getWizardCatalog = cache(async () => getPublishedCatalog(getPrisma()));

export async function findDevice(code: string) {
  const catalog = await getWizardCatalog();
  return catalog.find((d) => d.code === decodeURIComponent(code)) ?? null;
}

export async function findOperation(deviceCode: string, opCode: string) {
  const device = await findDevice(deviceCode);
  const op = device?.operations.find((o) => o.code === decodeURIComponent(opCode)) ?? null;
  return device && op ? { device, op } : null;
}

/** Demo/önizleme ortamı: örnek içerik uyarısı gösterilir. */
export const isDemoContent = () => process.env.DEMO_CONTENT === "1";

export const checkPaths = {
  devices: () => "/kontrol",
  operations: (d: string) => `/kontrol/${encodeURIComponent(d)}`,
  params: (d: string, o: string) => `/kontrol/${encodeURIComponent(d)}/${encodeURIComponent(o)}`,
  result: (d: string, o: string) =>
    `/kontrol/${encodeURIComponent(d)}/${encodeURIComponent(o)}/sonuc`,
};
