import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import type { Db } from "../types";

/**
 * Platform yöneticisini oluşturur ya da günceller (idempotent). Faz 1'de kayıt (sign-up) kapalı;
 * ilk admin bu yolla oluşturulur. Parola Better Auth'un kendi hash fonksiyonuyla saklanır.
 */
export async function ensurePlatformAdmin(
  db: Db,
  input: { email: string; password: string; name?: string },
): Promise<{ id: string; created: boolean }> {
  const email = input.email.trim().toLowerCase();
  if (input.password.length < 12) throw new Error("Admin parolası en az 12 karakter olmalı");
  const hash = await hashPassword(input.password);

  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    await db.user.update({ where: { id: existing.id }, data: { platformRole: "admin" } });
    await db.account.updateMany({
      where: { userId: existing.id, providerId: "credential" },
      data: { password: hash },
    });
    return { id: existing.id, created: false };
  }

  const id = randomUUID();
  await db.user.create({
    data: {
      id,
      email,
      name: input.name ?? "Platform Admin",
      emailVerified: true,
      platformRole: "admin",
      accounts: {
        create: { id: randomUUID(), accountId: id, providerId: "credential", password: hash },
      },
    },
  });
  return { id, created: true };
}
