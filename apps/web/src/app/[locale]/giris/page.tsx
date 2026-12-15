import { getTranslations, setRequestLocale } from "next-intl/server";
import { Card, CardTitle } from "@/components/ui/card";
import { SignInForm } from "./sign-in-form";

export default async function SignInPage({ params, searchParams }: PageProps<"/[locale]/giris">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Auth");
  const { next } = await searchParams;
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center p-6">
      <Card>
        <CardTitle>{t("signInTitle")}</CardTitle>
        <SignInForm next={typeof next === "string" ? next : "/admin"} />
      </Card>
    </main>
  );
}
