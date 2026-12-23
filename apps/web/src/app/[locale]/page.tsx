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
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center gap-5 p-6 text-center">
      <ShieldCheck className="size-14 text-primary" aria-hidden />
      <h1 className="text-4xl font-bold tracking-tight">{t("title")}</h1>
      <p className="text-lg text-muted-foreground">{t("subtitle")}</p>
      <Button asChild size="lg" className="mt-2 h-12 px-8 text-base">
        <Link href="/kontrol" data-testid="start-check">
          {t("cta")}
          <ArrowRight aria-hidden />
        </Link>
      </Button>
      {isPlatformAdmin(session) && (
        <Link href="/admin" className="text-sm font-medium text-primary hover:underline">
          {t("adminLink")}
        </Link>
      )}
      <footer className="mt-8 text-xs text-muted-foreground">{t("disclaimer")}</footer>
    </main>
  );
}
