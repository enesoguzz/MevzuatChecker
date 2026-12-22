"use server";

import {
  addEvidence,
  addFileEvidence,
  ContentError,
  getPublishedCatalog,
  saveCheck,
  setCheckStatus,
} from "@uyumkontrol/content";
import { getPrisma } from "@uyumkontrol/db";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { runAction, str, type ActionState } from "@/server/action";
import { canWriteChecks, getMemberContext } from "@/server/org";
import { parseTrialParams } from "@/server/rule-trial";
import { getEvidenceStorage } from "@/server/storage";

async function writer() {
  const ctx = await getMemberContext();
  if (!ctx || !canWriteChecks(ctx.role)) throw new ContentError("not_found", "Yetki yok");
  return ctx;
}

/** Formdaki p_* alanlarını arama parametresi biçimine çevirir (çoklu seçimler liste). */
function formParams(fd: FormData): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [k, v] of fd.entries()) {
    if (k.startsWith("p_") && typeof v === "string") (out[k] ??= []).push(v);
  }
  return out;
}

/** Kontrolü kaydeder. Sonuç sunucuda, yayımlanmış içerikle yeniden hesaplanır. */
export async function saveCheckAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  let id = "";
  const state = await runAction(async () => {
    const ctx = await writer();
    const opId = str(fd, "operationId");
    const op = (await getPublishedCatalog(getPrisma()))
      .flatMap((d) => d.operations)
      .find((o) => o.id === opId);
    if (!op) throw new ContentError("not_found", "İşlem yayında değil");
    const res = await saveCheck(
      getPrisma(),
      ctx.db,
      { userId: ctx.session.user.id },
      {
        operationId: opId,
        params: parseTrialParams(op.parameters, formParams(fd)),
        reference: str(fd, "reference"),
      },
    );
    if (!res.ok) throw new ContentError("validation", res.error);
    id = res.id;
  });
  if (state?.ok && id) {
    revalidatePath("/kontroller");
    redirect(`/kontroller/${id}?kaydedildi=1`);
  }
  return state;
}

export async function setCheckStatusAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const checkId = str(fd, "checkId");
  const to = str(fd, "to");
  const state = await runAction(async () => {
    const ctx = await writer();
    if (to !== "applied" && to !== "cancelled") throw new ContentError("validation", "Durum");
    await setCheckStatus(ctx.db, { userId: ctx.session.user.id }, checkId, to);
  });
  revalidatePath(`/kontroller/${checkId}`);
  return state;
}

export async function addEvidenceAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const checkId = str(fd, "checkId");
  const state = await runAction(async () => {
    const ctx = await writer();
    const actor = { userId: ctx.session.user.id };
    const kind = str(fd, "type");
    if (kind === "file") {
      const file = fd.get("file");
      if (!(file instanceof File) || file.size === 0) {
        throw new ContentError("validation", "Dosya", [{ path: "file", message: "required" }]);
      }
      await addFileEvidence(ctx.db, getEvidenceStorage(), actor, checkId, {
        fileName: file.name,
        data: new Uint8Array(await file.arrayBuffer()),
        text: str(fd, "text"),
      });
      return;
    }
    const type = kind === "link" ? "link" : "text";
    await addEvidence(ctx.db, actor, checkId, { type, text: str(fd, "text"), url: str(fd, "url") });
  });
  revalidatePath(`/kontroller/${checkId}`);
  return state;
}
