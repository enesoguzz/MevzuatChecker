import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { getAuth } from "./auth";

export const getSession = cache(async () => {
  return getAuth().api.getSession({ headers: await headers() });
});

export type Session = NonNullable<Awaited<ReturnType<typeof getSession>>>;

export function isPlatformAdmin(session: Session | null): boolean {
  return session?.user.platformRole === "admin";
}

/** Platform admini değilse giriş sayfasına yönlendirir (oturum yoksa) ya da 404 verir. */
export async function requirePlatformAdmin(): Promise<Session> {
  const session = await getSession();
  if (!session) redirect("/giris?next=/admin");
  // Yetkisiz kullanıcıya panelin varlığı gösterilmez.
  if (!isPlatformAdmin(session)) notFound();
  return session;
}
