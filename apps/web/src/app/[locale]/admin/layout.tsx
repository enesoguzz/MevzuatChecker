import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { requirePlatformAdmin } from "@/server/session";
import { signOutAction } from "../giris/actions";

const NAV = [
  ["/admin", "dashboard"],
  ["/admin/mevzuat", "regulations"],
  ["/admin/kontroller", "controls"],
  ["/admin/cihaz-tipleri", "deviceTypes"],
  ["/admin/islemler", "operations"],
  ["/admin/kurallar", "rules"],
  ["/admin/kural-deneme", "trial"],
  ["/admin/kurumlar", "orgs"],
  ["/admin/ice-aktar", "import"],
  ["/admin/gecmis", "history"],
  ["/islemler", "catalog"],
] as const;

export default async function AdminLayout({ children }: LayoutProps<"/[locale]/admin">) {
  const session = await requirePlatformAdmin();
  const t = await getTranslations("Admin");
  const tAuth = await getTranslations("Auth");

  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <aside className="border-b bg-muted/30 p-4 md:w-60 md:border-r md:border-b-0">
        <p className="mb-4 font-semibold">{t("title")}</p>
        <nav className="flex flex-wrap gap-1 md:flex-col">
          {NAV.map(([href, key]) => (
            <Link key={href} href={href} className="rounded-md px-2 py-1.5 text-sm hover:bg-accent">
              {t(`nav.${key}`)}
            </Link>
          ))}
        </nav>
        <div className="mt-6 border-t pt-4 text-xs text-muted-foreground">
          <p className="mb-2 truncate">{session.user.email}</p>
          <form action={signOutAction}>
            <Button type="submit" variant="outline" size="sm">
              {tAuth("signOut")}
            </Button>
          </form>
        </div>
      </aside>
      <div className="flex-1 p-4 md:p-8">
        <p className="mb-6 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          {t("contentWarning")}
        </p>
        {children}
      </div>
    </div>
  );
}
