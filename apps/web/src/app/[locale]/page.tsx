import { useTranslations } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import Link from "next/link";
import { use } from "react";
import { Button } from "@/components/ui/button";

export default function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = use(params);
  setRequestLocale(locale);
  const t = useTranslations("Home");

  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-4 p-6">
      <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
      <p className="text-muted-foreground">{t("subtitle")}</p>
      <p className="text-sm">{t("comingSoon")}</p>
      <div className="flex flex-wrap gap-3">
        <Button asChild>
          <Link href="/islemler">{t("catalogLink")}</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/admin">{t("adminLink")}</Link>
        </Button>
      </div>
      <footer className="mt-8 border-t pt-4 text-xs text-muted-foreground">
        {t("disclaimer")}
      </footer>
    </main>
  );
}
