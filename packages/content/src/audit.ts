import type { Prisma } from "@uyumkontrol/db";
import type { Actor, ContentEntity, Tx } from "./types";

export type ContentAction =
  | "content.create"
  | "content.update"
  | "content.status"
  | "content.delete"
  | "content.new_version"
  | "content.import";

/** Platform seviyesi (orgId yok) içerik değişikliği kaydı. audit_log append-only'dir. */
export async function auditContent(
  tx: Tx,
  actor: Actor,
  action: ContentAction,
  entityType: ContentEntity | "parameter" | "controlArticleMap" | "vendor",
  entityId: string,
  before: unknown,
  after: unknown,
  meta?: Record<string, unknown>,
): Promise<void> {
  await tx.auditLog.create({
    data: {
      orgId: null,
      actorUserId: actor.userId,
      action,
      entityType,
      entityId,
      before: toJson(before),
      after: toJson(after),
      meta: meta ? toJson(meta) : undefined,
    },
  });
}

function toJson(v: unknown): Prisma.InputJsonValue | undefined {
  if (v === undefined || v === null) return undefined;
  return JSON.parse(JSON.stringify(v)) as Prisma.InputJsonValue;
}
