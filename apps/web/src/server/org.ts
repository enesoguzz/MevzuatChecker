import "server-only";
import { getPrisma, tenantDb, type MembershipRole, type TenantDb } from "@uyumkontrol/db";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getSession, type Session } from "./session";

export interface MemberContext {
  session: Session;
  org: { id: string; name: string };
  role: MembershipRole;
  db: TenantDb;
}

/**
 * Oturum açmış kullanıcının kurumu. Kullanıcının üyeliklerini bulmak, kurum kimliği henüz
 * bilinmediği için tenantDb dışında yapılan tek sorgudur (yalnızca kendi üyelikleri okunur).
 * Birden çok kurum varsa (MSP, Faz 5) şimdilik en eski üyelik kullanılır.
 */
export const getMemberContext = cache(async (): Promise<MemberContext | null> => {
  const session = await getSession();
  if (!session) return null;
  const m = await getPrisma().membership.findFirst({
    where: { userId: session.user.id },
    orderBy: { createdAt: "asc" },
    include: { org: { select: { id: true, name: true } } },
  });
  if (!m) return null;
  return { session, org: m.org, role: m.role, db: tenantDb(getPrisma(), m.org.id) };
});

/** Oturum yoksa girişe yönlendirir; kurum üyeliği yoksa `null` döner (sayfa uyarı gösterir). */
export async function requireSignedIn(next: string): Promise<Session> {
  const session = await getSession();
  if (!session) redirect(`/giris?next=${encodeURIComponent(next)}`);
  return session;
}

/** Kontrol değiştiren aksiyonlar için: auditor rolü yalnızca okuyabilir. */
export function canWriteChecks(role: MembershipRole): boolean {
  return role !== "auditor";
}
