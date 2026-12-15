import "server-only";
import { getPrisma } from "@uyumkontrol/db";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";

function createAuth() {
  return betterAuth({
    appName: "UyumKontrol",
    database: prismaAdapter(getPrisma(), { provider: "postgresql" }),
    emailAndPassword: {
      enabled: true,
      // Faz 1: kayıt kapalı; platform admini seed ile oluşturulur. Kayıt/davet Faz 5'te.
      disableSignUp: true,
      minPasswordLength: 12,
    },
    user: {
      additionalFields: {
        platformRole: { type: "string", required: false, input: false },
      },
    },
    session: {
      expiresIn: 60 * 60 * 8, // 8 saat
      updateAge: 60 * 60,
    },
    plugins: [nextCookies()],
  });
}

type Auth = ReturnType<typeof createAuth>;
const globalForAuth = globalThis as unknown as { __auth?: Auth };

/** Better Auth örneği (ilk kullanımda oluşturulur; derleme sırasında DB bağlantısı gerektirmez). */
export function getAuth(): Auth {
  globalForAuth.__auth ??= createAuth();
  return globalForAuth.__auth;
}
