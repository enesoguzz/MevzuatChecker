import { useTranslations } from "next-intl";
import type { ContentStatus } from "@uyumkontrol/shared";
import { Badge } from "@/components/ui/badge";

const VARIANT = {
  draft: "muted",
  reviewed: "info",
  published: "success",
  archived: "outline",
} as const;

export function StatusBadge({ status }: { status: ContentStatus }) {
  const t = useTranslations("Status");
  return (
    <Badge variant={VARIANT[status]} data-status={status}>
      {t(status)}
    </Badge>
  );
}
