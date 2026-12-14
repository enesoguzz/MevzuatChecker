import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client";

/**
 * Uygulama genelinde tek PrismaClient örneği.
 * Next.js geliştirme modunda hot reload sırasında bağlantı sızmasını önlemek için globalThis'te saklanır.
 *
 * Not: Faz 1'den itibaren uygulama kodu bu istemciyi doğrudan değil,
 * tenant kapsamlı yardımcı katman üzerinden kullanacak.
 */
const globalForPrisma = globalThis as unknown as { __prisma?: PrismaClient };

export function createPrismaClient(connectionString = process.env.DATABASE_URL): PrismaClient {
  if (!connectionString) {
    throw new Error("DATABASE_URL tanımlı değil");
  }
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

export function getPrisma(): PrismaClient {
  globalForPrisma.__prisma ??= createPrismaClient();
  return globalForPrisma.__prisma;
}
