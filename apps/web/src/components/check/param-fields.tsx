import type { ParameterDefinition } from "@uyumkontrol/shared";
import { getTranslations } from "next-intl/server";
import { PARAM_PREFIX } from "@/server/rule-trial";

type Param = Pick<
  ParameterDefinition,
  "key" | "label" | "type" | "options" | "required" | "helpText"
>;

const chip =
  "cursor-pointer rounded-lg border bg-white px-4 py-2 text-sm font-medium shadow-xs transition select-none hover:border-slate-400 has-[:checked]:border-slate-900 has-[:checked]:bg-slate-900 has-[:checked]:text-white has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-slate-400";

/** Dinamik parametre alanları (istemci JS'i gerekmez; GET formu). */
export async function ParamFields({
  parameters,
  values,
}: {
  parameters: Param[];
  values: Record<string, string[]>;
}) {
  const t = await getTranslations("Check.params");
  return (
    <div className="flex flex-col divide-y rounded-2xl border bg-white shadow-sm">
      {parameters.map((p, i) => {
        const name = PARAM_PREFIX + p.key;
        const current = values[name] ?? [];
        const options =
          p.type === "bool"
            ? [
                { value: "true", label: t("yes") },
                { value: "false", label: t("no") },
              ]
            : p.options;
        return (
          <fieldset key={p.key} className="flex flex-col gap-3 p-5" data-param={p.key}>
            <legend className="sr-only">{p.label}</legend>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-medium">
                <span className="mr-2 text-muted-foreground">{i + 1}.</span>
                {p.label}
              </p>
              <span className="text-xs text-muted-foreground">
                {p.required ? t("required") : t("optional")}
              </span>
            </div>
            {p.helpText && <p className="-mt-2 text-sm text-muted-foreground">{p.helpText}</p>}
            {p.type === "enum" || p.type === "bool" ? (
              <div className="flex flex-wrap gap-2">
                {options.map((o) => (
                  <label key={o.value} className={chip}>
                    <input
                      type="radio"
                      name={name}
                      value={o.value}
                      required={p.required}
                      defaultChecked={current[0] === o.value}
                      className="sr-only"
                    />
                    {o.label}
                  </label>
                ))}
                {!p.required && (
                  <label className={chip}>
                    <input
                      type="radio"
                      name={name}
                      value=""
                      defaultChecked={!current[0]}
                      className="sr-only"
                    />
                    {t("none")}
                  </label>
                )}
              </div>
            ) : p.type === "multi_enum" ? (
              <div className="flex flex-wrap gap-2">
                {p.options.map((o) => (
                  <label key={o.value} className={chip}>
                    <input
                      type="checkbox"
                      name={name}
                      value={o.value}
                      defaultChecked={current.includes(o.value)}
                      className="sr-only"
                    />
                    {o.label}
                  </label>
                ))}
              </div>
            ) : (
              <input
                name={name}
                type={p.type === "number" ? "number" : "text"}
                step="any"
                required={p.required}
                defaultValue={current[0] ?? ""}
                className="h-10 max-w-xs rounded-md border px-3 text-sm"
              />
            )}
          </fieldset>
        );
      })}
    </div>
  );
}
