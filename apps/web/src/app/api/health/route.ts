import { checkDbHealth, getPrisma } from "@uyumkontrol/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = await checkDbHealth(getPrisma());
  const ok = db.ok && db.vectorExtension;
  return Response.json({ status: ok ? "ok" : "degraded", db }, { status: ok ? 200 : 503 });
}
