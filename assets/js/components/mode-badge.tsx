import { FlaskConical, Radio } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/** Modo da operação/chave: produção (marca) ou teste (âmbar). */
export function ModeBadge({ mode }: { mode: "live" | "test" | string }) {
  const { t } = useTranslation();
  const live = mode === "live";

  return (
    <Badge
      variant="outline"
      className={cn(
        "gap-1",
        live ? "border-primary/30 bg-primary/10 text-primary" : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
      )}
    >
      {live ? <Radio className="size-3" /> : <FlaskConical className="size-3" />}
      {t(`mode.${mode}`)}
    </Badge>
  );
}
