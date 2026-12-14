import { z } from "zod";

/** Mevzuat içeriği ve kuralların inceleme durumu. Yalnızca `published` son kullanıcıya görünür. */
export const REVIEW_STATUSES = ["draft", "reviewed", "published"] as const;

export const reviewStatusSchema = z.enum(REVIEW_STATUSES);
export type ReviewStatus = z.infer<typeof reviewStatusSchema>;
