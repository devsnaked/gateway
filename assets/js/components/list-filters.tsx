import { router } from "@inertiajs/react";
import { useTranslation } from "react-i18next";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Ref } from "@/types/payments";

const ALL = "__all__";

/**
 * Filtros de status e (para a plataforma) de cliente. Mudar um filtro volta
 * para a primeira página e recarrega só a lista (`prop`). As props chegam em
 * camelCase (`merchantId`); a URL continua com `merchant_id`.
 */
export function ListFilters({
  prop,
  filters,
  statuses,
  merchants,
}: {
  prop: string;
  filters: Record<string, string | undefined>;
  statuses: string[];
  merchants?: Ref[];
}) {
  const { t } = useTranslation();

  const apply = (key: string, value: string) => {
    const params = new URLSearchParams(window.location.search);
    params.delete("cursor");
    if (value === ALL) params.delete(key);
    else params.set(key, value);
    router.get(`${window.location.pathname}?${params}`, {}, { only: [prop, "filters"], preserveState: true });
  };

  return (
    <div className="flex flex-wrap gap-2">
      <Select value={filters.status ?? ALL} onValueChange={(value) => apply("status", value)}>
        <SelectTrigger className="w-44" aria-label={t("common.status")} data-testid="filter-status">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{t("common.all")}</SelectItem>
          {statuses.map((status) => (
            <SelectItem key={status} value={status}>
              {t(`status.${status}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {merchants && merchants.length > 0 && (
        <Select value={filters.merchantId ?? ALL} onValueChange={(value) => apply("merchant_id", value)}>
          <SelectTrigger className="w-56" aria-label={t("common.merchant")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t("common.allMerchants")}</SelectItem>
            {merchants.map((merchant) => (
              <SelectItem key={merchant.id} value={merchant.id}>
                {merchant.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </div>
  );
}
