import { z } from "zod";

/**
 * İçerik (mevzuat, madde, kontrol, işlem, kural…) yaşam döngüsü.
 * - draft → reviewed → published
 * - archived: artık geçerli değil (ör. kuralın eski sürümü ya da yayından kaldırılmış içerik)
 * Yalnızca `published` içerik son kullanıcıya görünür.
 */
export const CONTENT_STATUSES = ["draft", "reviewed", "published", "archived"] as const;
export const contentStatusSchema = z.enum(CONTENT_STATUSES);
export type ContentStatus = z.infer<typeof contentStatusSchema>;

/** Geriye uyumluluk: inceleme akışındaki aktif durumlar. */
export const REVIEW_STATUSES = ["draft", "reviewed", "published"] as const;
export const reviewStatusSchema = z.enum(REVIEW_STATUSES);
export type ReviewStatus = z.infer<typeof reviewStatusSchema>;

/** İzin verilen durum geçişleri (inceleme akışı). */
export const STATUS_TRANSITIONS: Readonly<Record<ContentStatus, readonly ContentStatus[]>> = {
  draft: ["reviewed"],
  reviewed: ["published", "draft"],
  published: ["archived"],
  archived: ["draft"],
};

export function canTransition(from: ContentStatus, to: ContentStatus): boolean {
  return STATUS_TRANSITIONS[from].includes(to);
}
