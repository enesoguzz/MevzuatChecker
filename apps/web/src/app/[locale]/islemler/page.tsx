import { getPublishedCatalog } from "@uyumkontrol/content";
import { getPrisma } from "@uyumkontrol/db";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Card, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

/** Son kullanıcı kataloğu: YALNIZCA yayımlanmış içerik. */
export default async function CatalogPage({ params }: PageProps<"/[locale]/islemler">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Catalog");
  const tType = await getTranslations("ParamType");
  const tHome = await getTranslations("Home");
  const catalog = await getPublishedCatalog(getPrisma());
  const withOps = catalog.filter((dt) => dt.operations.length > 0);

  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-6 p-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </header>
      {withOps.length === 0 && <p data-testid="catalog-empty">{t("empty")}</p>}
      {withOps.map((dt) => (
        <section key={dt.id} className="flex flex-col gap-3" data-testid={`device-${dt.code}`}>
          <h2 className="text-lg font-semibold">{dt.name}</h2>
          {dt.operations.map((op) => (
            <Card key={op.id} data-testid={`operation-${op.code}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>{op.name}</CardTitle>
                <div className="flex gap-2">
                  {op.vendor && <Badge variant="outline">{op.vendor.name}</Badge>}
                  <Badge variant="secondary">
                    {t("ruleCount", { count: op.publishedRuleCount })}
                  </Badge>
                </div>
              </div>
              {op.description && <p className="text-sm text-muted-foreground">{op.description}</p>}
              {op.parameters.length > 0 && (
                <div>
                  <p className="mb-1 text-xs font-medium uppercase text-muted-foreground">
                    {t("parameters")}
                  </p>
                  <ul className="flex flex-col gap-1 text-sm">
                    {op.parameters.map((p) => (
                      <li key={p.key}>
                        {p.label}{" "}
                        <span className="text-xs text-muted-foreground">
                          ({tType(p.type)}
                          {p.options.length
                            ? `: ${p.options.map((o) => o.label).join(", ")}`
                            : ""}{" "}
                          · {p.required ? t("required") : t("optional")})
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Card>
          ))}
        </section>
      ))}
      <footer className="border-t pt-4 text-xs text-muted-foreground">{tHome("disclaimer")}</footer>
    </main>
  );
}
