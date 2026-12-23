import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Kanıt dosyası deposu. Lokal geliştirme/demo: disk (`EVIDENCE_DIR`). Canlı ortam (Vercel) dosya sistemi
 * kalıcı olmadığından buluta (S3 uyumlu) bir uygulama eklenecek; arayüz aynı kalır.
 * Anahtar `<orgId>/<checkId>/<uuid>` biçimindedir; kullanıcı girdisi anahtara girmez.
 */
export interface EvidenceStorage {
  put(key: string, data: Uint8Array): Promise<void>;
  get(key: string): Promise<Uint8Array | null>;
}

const KEY = /^[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\/[A-Za-z0-9-]+$/;

export class LocalDiskStorage implements EvidenceStorage {
  constructor(private readonly dir: string) {}

  private file(key: string): string {
    if (!KEY.test(key)) throw new Error("Geçersiz kanıt anahtarı");
    return path.join(this.dir, key);
  }

  async put(key: string, data: Uint8Array): Promise<void> {
    const f = this.file(key);
    await mkdir(path.dirname(f), { recursive: true });
    await writeFile(f, data, { flag: "wx" });
  }

  async get(key: string): Promise<Uint8Array | null> {
    try {
      return new Uint8Array(await readFile(this.file(key)));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw e;
    }
  }
}

/** Bellek içi depo (testler için). */
export class MemoryStorage implements EvidenceStorage {
  readonly files = new Map<string, Uint8Array>();
  async put(key: string, data: Uint8Array) {
    if (this.files.has(key)) throw new Error("exists");
    this.files.set(key, data);
  }
  async get(key: string) {
    return this.files.get(key) ?? null;
  }
}
