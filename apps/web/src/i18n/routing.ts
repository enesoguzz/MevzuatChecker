import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["tr", "en"],
  defaultLocale: "tr",
  // Türkçe URL'lerde önek yok (/), İngilizce /en altında.
  localePrefix: "as-needed",
  // İngilizce içerik hazır olana kadar tarayıcı diline göre yönlendirme yapılmaz; varsayılan her zaman Türkçe.
  localeDetection: false,
});

export type Locale = (typeof routing.locales)[number];
