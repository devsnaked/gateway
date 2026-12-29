import { useTranslation } from "react-i18next";

import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatDateTime } from "@/lib/format";
import type { Environment, Provider } from "@/types/providers";

/** Ambiente do provedor: produção em destaque, sandbox discreto. */
export function EnvironmentBadge({ environment }: { environment: Environment }) {
  const { t } = useTranslation();
  return (
    <Badge variant={environment === "production" ? "default" : "outline"}>
      {t(`providers.environments.${environment}`)}
    </Badge>
  );
}

export function ActiveBadge({ active }: { active: boolean }) {
  const { t } = useTranslation();
  return <Badge variant={active ? "secondary" : "outline"}>{t(active ? "common.active" : "common.inactive")}</Badge>;
}

/** Resultado do último teste de conexão (o erro aparece no tooltip). */
export function LastCheckBadge({ provider }: { provider: Pick<Provider, "lastCheckedAt" | "lastCheckError"> }) {
  const { t } = useTranslation();

  if (!provider.lastCheckedAt) return <Badge variant="outline">{t("providers.check.never")}</Badge>;

  if (!provider.lastCheckError) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge variant="default">{t("providers.check.ok")}</Badge>
        </TooltipTrigger>
        <TooltipContent>{formatDateTime(provider.lastCheckedAt)}</TooltipContent>
      </Tooltip>
    );
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge variant="destructive">{t("providers.check.failed")}</Badge>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs break-words">
        {formatDateTime(provider.lastCheckedAt)} — {provider.lastCheckError}
      </TooltipContent>
    </Tooltip>
  );
}
