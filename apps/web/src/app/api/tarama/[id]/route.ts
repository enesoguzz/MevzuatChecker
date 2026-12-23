import { getScan } from "@uyumkontrol/content";
import { getMemberContext } from "@/server/org";

/** Maskeli config kopyası: yalnızca aynı kurumun üyeleri; her zaman ek olarak sunulur. */
export async function GET(_req: Request, ctx: RouteContext<"/api/tarama/[id]">) {
  const { id } = await ctx.params;
  const member = await getMemberContext();
  const scan = member && (await getScan(member.db, id));
  if (!scan) return new Response("Not found", { status: 404 });
  const name = `maskeli-${scan.fileName}`;
  const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return new Response(scan.maskedConfig, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
