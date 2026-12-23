import type { ParameterDefinition } from "@uyumkontrol/shared";
import { getTranslations } from "next-intl/server";
import { cn } from "@/lib/utils";
import { PARAM_PREFIX } from "@/server/rule-trial";

type Param = Pick<
  ParameterDefinition,
  "key" | "label" | "type" | "options" | "required" | "helpText"
>;

const chip =
  "flex min-h-11 cursor-pointer items-center rounded-xl border bg-white px-5 py-2 font-medium transition select-none hover:border-primary/60 hover:bg-primary/5 has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:text-white has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2";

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
    <div className="flex flex-col divide-y rounded-2xl border bg-white">
      {parameters.map((p) => {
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
            <p className="text-lg font-semibold">
              {p.label}
              {!p.required && (
                <span className="ml-2 text-sm font-normal text-muted-foreground">
                  ({t("optional")})
                </span>
              )}
            </p>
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
                  <label
                    className={cn(
                      chip,
                      "text-muted-foreground has-[:checked]:border-slate-300 has-[:checked]:bg-slate-100 has-[:checked]:text-slate-700",
                    )}
                  >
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
                className="h-11 max-w-xs rounded-xl border px-3"
              />
            )}
          </fieldset>
        );
      })}
    </div>
  );
}
