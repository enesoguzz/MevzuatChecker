import { ShieldCheck } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { AppNav } from "@/components/app-nav";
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
  const nav = [
    { href: "/kontrol", label: t("nav.newCheck") },
    { href: "/taramalar", label: t("nav.scan") },
    { href: "/kontroller", label: t("nav.history") },
    ...(isPlatformAdmin(session) ? [{ href: "/admin", label: t("nav.admin") }] : []),
  ];

  return (
    <div className="flex min-h-dvh flex-col bg-slate-50">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-1 px-4 py-2.5">
          <Link href="/kontrol" className="flex items-center gap-2 text-lg font-bold">
            <ShieldCheck className="size-6 text-primary" aria-hidden />
            {t("brand")}
          </Link>
          <div className="order-last w-full sm:order-none sm:w-auto">
            <AppNav items={nav} />
          </div>
          <div className="ml-auto flex items-center gap-2 text-sm">
            <span
              className="hidden max-w-56 truncate text-muted-foreground sm:block"
              title={session.user.name}
              data-testid="org-name"
            >
              {ctx?.org.name ?? "—"}
            </span>
            <form action={signOutAction}>
              <Button type="submit" variant="ghost" size="sm">
                {tAuth("signOut")}
              </Button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:py-10">
        {ctx ? (
          children
        ) : (
          <div className="mx-auto max-w-lg rounded-2xl border bg-white p-6">
            <h1 className="mb-2 text-lg font-semibold">{t("noOrgTitle")}</h1>
            <p className="text-muted-foreground">{t("noOrgBody")}</p>
          </div>
        )}
      </main>
      <footer
        className="px-4 py-5 text-center text-xs text-muted-foreground"
        data-testid="disclaimer"
      >
        {t("disclaimer")}
      </footer>
    </div>
  );
}
