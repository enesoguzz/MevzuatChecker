import { getScan } from "@uyumkontrol/content";
import { routing } from "@/i18n/routing";
import { getMemberContext } from "@/server/org";
import { renderScanReport } from "@/server/scan-report";
import { isDemoContent } from "@/server/wizard";

/** Tamamlanmış taramanın PDF raporu: yalnızca aynı kurumun üyeleri. Kayıtlı sonuç aynen yazılır. */
export async function GET(req: Request, ctx: RouteContext<"/api/tarama/[id]/rapor">) {
  const { id } = await ctx.params;
  const member = await getMemberContext();
  const scan = member && (await getScan(member.db, id));
  if (!scan?.stored) return new Response("Not found", { status: 404 });
  const wanted = new URL(req.url).searchParams.get("dil");
  const locale = routing.locales.find((l) => l === wanted) ?? routing.defaultLocale;
  const pdf = await renderScanReport({
    scan: { ...scan, stored: scan.stored },
    orgName: member!.org.name,
    demo: isDemoContent(),
    locale,
  });
  const device = (scan.hostname ?? "cihaz").replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 60);
  const day = scan.stored.evaluatedAt.slice(0, 10);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="tarama-raporu-${device}-${day}.pdf"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
