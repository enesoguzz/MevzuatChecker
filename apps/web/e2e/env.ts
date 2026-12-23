import path from "node:path";
import { config } from "dotenv";

config({ path: path.resolve(import.meta.dirname, "../../../.env"), quiet: true });

/**
 * E2E testleri ayrı bir veritabanında çalışır (`DATABASE_URL_E2E`), böylece test kayıtları
 * geliştirme veritabanını kirletmez. Tanımlı değilse (CI) `DATABASE_URL` kullanılır.
 */
export const e2eDatabaseUrl = process.env.DATABASE_URL_E2E ?? process.env.DATABASE_URL;
