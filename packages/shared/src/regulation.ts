import { z } from "zod";

/** Mevzuat belgesi türleri (Prisma `RegulationKind` ile aynı sırada). */
export const REGULATION_KINDS = [
  "law",
  "presidential_decree",
  "bylaw",
  "communique",
  "circular",
  "guide",
  "standard",
  "other",
] as const;
export const regulationKindSchema = z.enum(REGULATION_KINDS);
export type RegulationKind = z.infer<typeof regulationKindSchema>;
