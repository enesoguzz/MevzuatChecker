import { z } from "zod";

/** İşlem parametresi tipleri. `multi_enum`: birden fazla seçenek seçilebilir (ör. yönetim protokolleri). */
export const PARAMETER_TYPES = ["enum", "multi_enum", "bool", "number", "text"] as const;
export const parameterTypeSchema = z.enum(PARAMETER_TYPES);
export type ParameterType = z.infer<typeof parameterTypeSchema>;

export const KEY_PATTERN = /^[a-z][a-z0-9_]*$/;
export const keySchema = z
  .string()
  .regex(KEY_PATTERN, "Anahtar küçük harf, rakam ve _ içerebilir, harfle başlamalı");

export const parameterOptionSchema = z.object({
  value: keySchema,
  label: z.string().min(1),
});
export type ParameterOption = z.infer<typeof parameterOptionSchema>;

export const parameterDefinitionSchema = z
  .object({
    key: keySchema,
    label: z.string().min(1),
    type: parameterTypeSchema,
    options: z.array(parameterOptionSchema).default([]),
    required: z.boolean().default(true),
    order: z.number().int().default(0),
    helpText: z.string().nullish(),
  })
  .superRefine((p, ctx) => {
    const needsOptions = p.type === "enum" || p.type === "multi_enum";
    if (needsOptions && p.options.length === 0) {
      ctx.addIssue({ code: "custom", path: ["options"], message: "Seçenek listesi gerekli" });
    }
    if (!needsOptions && p.options.length > 0) {
      ctx.addIssue({ code: "custom", path: ["options"], message: "Bu tip seçenek almaz" });
    }
    const values = p.options.map((o) => o.value);
    if (new Set(values).size !== values.length) {
      ctx.addIssue({
        code: "custom",
        path: ["options"],
        message: "Seçenek değerleri benzersiz olmalı",
      });
    }
  });
export type ParameterDefinition = z.infer<typeof parameterDefinitionSchema>;

/**
 * Kurum profilinden kural koşullarında kullanılabilen alanlar (`org.<alan>`).
 * Faz 5 onboarding ile genişleyebilir.
 */
export const ORG_PROFILE_FIELDS = {
  sector: { type: "text" },
  isCriticalInfrastructure: { type: "bool" },
  processesPersonalData: { type: "bool" },
  regulations: { type: "multi_text" },
} as const satisfies Record<string, { type: "text" | "bool" | "multi_text" }>;
export type OrgProfileField = keyof typeof ORG_PROFILE_FIELDS;
