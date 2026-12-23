"use server";

import { CONFIG_VENDORS, type ConfigVendor } from "@uyumkontrol/config-parser";
import { completeScan, ContentError, createScan } from "@uyumkontrol/content";
import { getPrisma } from "@uyumkontrol/db";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { runAction, str, type ActionState } from "@/server/action";
import { canWriteChecks, getMemberContext } from "@/server/org";
import { ANSWER_PREFIX } from "@/server/scan";

async function writer() {
  const ctx = await getMemberContext();
  if (!ctx || !canWriteChecks(ctx.role)) throw new ContentError("not_found", "Yetki yok");
  return ctx;
}

/** Dosya yalnızca bellekte okunur; kaydedilen tek şey maskeli kopyadır. */
export async function createScanAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  let id = "";
  const state = await runAction(async () => {
    const ctx = await writer();
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) {
      throw new ContentError("validation", "Dosya", [{ path: "file", message: "required" }]);
    }
    const vendor = str(fd, "vendor");
    const scan = await createScan(
      ctx.db,
      { userId: ctx.session.user.id },
      {
        fileName: file.name,
        data: new Uint8Array(await file.arrayBuffer()),
        vendor: (CONFIG_VENDORS as readonly string[]).includes(vendor)
          ? (vendor as ConfigVendor)
          : null,
        reference: str(fd, "reference"),
      },
    );
    id = scan.id;
  });
  if (state?.ok && id) {
    revalidatePath("/taramalar");
    redirect(`/taramalar/${id}`);
  }
  return state;
}

export async function completeScanAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const id = str(fd, "scanId");
  const state = await runAction(async () => {
    const ctx = await writer();
    const answers = Object.fromEntries(
      [...fd.entries()]
        .filter(([k, v]) => k.startsWith(ANSWER_PREFIX) && typeof v === "string" && v !== "")
        .map(([k, v]) => [k.slice(ANSWER_PREFIX.length), v]),
    );
    await completeScan(getPrisma(), ctx.db, { userId: ctx.session.user.id }, id, answers);
  });
  revalidatePath("/taramalar");
  revalidatePath(`/taramalar/${id}`);
  return state;
}
