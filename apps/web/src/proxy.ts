import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

export default createMiddleware(routing);

export const config = {
  // api, Next.js iç yolları ve uzantılı dosyalar hariç tüm yollar.
  matcher: "/((?!api|trpc|_next|_vercel|.*\\..*).*)",
};
