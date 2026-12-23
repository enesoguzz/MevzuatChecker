import { ShieldCheck } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SignInForm } from "./sign-in-form";

export default async function SignInPage({ params, searchParams }: PageProps<"/[locale]/giris">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Auth");
  const { next } = await searchParams;
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center p-6">
      <div className="mb-6 flex flex-col items-center gap-2 text-center">
        <ShieldCheck className="size-10 text-primary" aria-hidden />
        <h1 className="text-2xl font-bold tracking-tight">{t("signInTitle")}</h1>
      </div>
      <SignInForm next={typeof next === "string" ? next : "/kontrol"} />
    </main>
  );
}
