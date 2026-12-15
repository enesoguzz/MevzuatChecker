import {
  parameterOptionSchema,
  type ParameterDefinition,
  type ParameterOption,
} from "@uyumkontrol/shared";
import { z } from "zod";
import type { Tx } from "./types";

const optionsSchema = z.array(parameterOptionSchema);

export function parseOptions(json: unknown): ParameterOption[] {
  const r = optionsSchema.safeParse(json);
  return r.success ? r.data : [];
}

export async function loadParameterDefinitions(
  tx: Tx,
  operationId: string,
): Promise<ParameterDefinition[]> {
  const rows = await tx.operationParameter.findMany({
    where: { operationId },
    orderBy: [{ order: "asc" }, { key: "asc" }],
  });
  return rows.map((p) => ({
    key: p.key,
    label: p.label,
    type: p.type,
    options: parseOptions(p.options),
    required: p.required,
    order: p.order,
    helpText: p.helpText,
  }));
}
