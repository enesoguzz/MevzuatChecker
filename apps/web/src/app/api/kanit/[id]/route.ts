import { readEvidenceFile } from "@uyumkontrol/content";
import { getMemberContext } from "@/server/org";
import { getEvidenceStorage } from "@/server/storage";

/** Kanıt dosyası indirme: yalnızca aynı kurumun üyeleri; her zaman ek olarak (inline değil) sunulur. */
export async function GET(_req: Request, ctx: RouteContext<"/api/kanit/[id]">) {
  const { id } = await ctx.params;
  const member = await getMemberContext();
  if (!member) return new Response("Not found", { status: 404 });
  const file = await readEvidenceFile(member.db, getEvidenceStorage(), id);
  if (!file) return new Response("Not found", { status: 404 });
  const ascii = file.fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return new Response(new Blob([file.data as Uint8Array<ArrayBuffer>]), {
    headers: {
      "Content-Type": file.contentType,
      "Content-Length": String(file.data.byteLength),
      "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
