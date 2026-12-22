import { ArrowRight, ShieldCheck } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getSession, isPlatformAdmin } from "@/server/session";

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Home");
  const session = await getSession();

  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-4 p-6">
      <ShieldCheck className="size-10 text-emerald-600" aria-hidden />
      <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
      <p className="text-muted-foreground">{t("subtitle")}</p>
      <p className="text-sm">{t("comingSoon")}</p>
      <div className="flex flex-wrap gap-3">
        <Button asChild size="lg">
          <Link href="/kontrol" data-testid="start-check">
            {t("cta")}
            <ArrowRight aria-hidden />
          </Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link href="/kontroller">{t("historyLink")}</Link>
        </Button>
        {(!session || isPlatformAdmin(session)) && (
          <Button asChild size="lg" variant="ghost">
            <Link href="/admin">{t("adminLink")}</Link>
          </Button>
        )}
      </div>
      <footer className="mt-8 border-t pt-4 text-xs text-muted-foreground">
        {t("disclaimer")}
      </footer>
    </main>
  );
}
