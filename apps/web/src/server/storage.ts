import "server-only";
import path from "node:path";
import { LocalDiskStorage, type EvidenceStorage } from "@uyumkontrol/content";

let storage: EvidenceStorage | null = null;

/**
 * Kanıt dosyası deposu. Şimdilik lokal disk (`EVIDENCE_DIR`, varsayılan `<uygulama>/.data/evidence`).
 * Canlı ortam (Vercel) için bulut depo uygulaması yayına alma adımında eklenecek (DECISIONS).
 */
export function getEvidenceStorage(): EvidenceStorage {
  storage ??= new LocalDiskStorage(
    path.resolve(process.env.EVIDENCE_DIR ?? path.join(process.cwd(), ".data/evidence")),
  );
  return storage;
}
