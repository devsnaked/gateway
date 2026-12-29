import { useTranslation } from "react-i18next";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/** Modo da operação/chave: produção neutro, teste destacado em âmbar (como nos gateways). */
export function ModeBadge({ mode }: { mode: "live" | "test" | string }) {
  const { t } = useTranslation();

  return (
    <Badge
      variant="outline"
      className={cn(mode === "test" && "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300")}
    >
      {t(`mode.${mode}`)}
    </Badge>
  );
}
