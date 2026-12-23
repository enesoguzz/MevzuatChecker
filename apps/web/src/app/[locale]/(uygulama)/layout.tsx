import { ShieldCheck } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getMemberContext, requireSignedIn } from "@/server/org";
import { isPlatformAdmin } from "@/server/session";
import { signOutAction } from "../giris/actions";

/** Son kullanıcı uygulaması: oturum zorunlu; kurum üyeliği yoksa uyarı gösterilir. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSignedIn("/kontrol");
  const ctx = await getMemberContext();
  const t = await getTranslations("App");
  const tAuth = await getTranslations("Auth");

  return (
    <div className="flex min-h-dvh flex-col bg-slate-50">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link href="/kontrol" className="flex items-center gap-2 font-semibold">
            <ShieldCheck className="size-6 text-emerald-600" aria-hidden />
            {t("brand")}
          </Link>
          <nav className="flex flex-wrap gap-1 text-sm">
            <Link href="/kontrol" className="rounded-md px-3 py-1.5 hover:bg-accent">
              {t("nav.newCheck")}
            </Link>
            <Link href="/taramalar" className="rounded-md px-3 py-1.5 hover:bg-accent">
              {t("nav.scan")}
            </Link>
            <Link href="/kontroller" className="rounded-md px-3 py-1.5 hover:bg-accent">
              {t("nav.history")}
            </Link>
            <Link href="/islemler" className="rounded-md px-3 py-1.5 hover:bg-accent">
              {t("nav.catalog")}
            </Link>
            {isPlatformAdmin(session) && (
              <Link href="/admin" className="rounded-md px-3 py-1.5 hover:bg-accent">
                {t("nav.admin")}
              </Link>
            )}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-xs text-muted-foreground">
            <span className="text-right">
              <span className="block font-medium text-foreground" data-testid="org-name">
                {ctx?.org.name ?? "—"}
              </span>
              {session.user.name}
            </span>
            <form action={signOutAction}>
              <Button type="submit" variant="outline" size="sm">
                {tAuth("signOut")}
              </Button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-8">
        {ctx ? (
          children
        ) : (
          <div className="mx-auto max-w-lg rounded-xl border bg-white p-6">
            <h1 className="mb-2 text-lg font-semibold">{t("noOrgTitle")}</h1>
            <p className="text-sm text-muted-foreground">{t("noOrgBody")}</p>
          </div>
        )}
      </main>
      <footer className="border-t bg-white py-4 text-center text-xs text-muted-foreground">
        {t("disclaimer")}
      </footer>
    </div>
  );
}
