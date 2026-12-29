import { router } from "@inertiajs/react";
import { useTranslation } from "react-i18next";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Ref } from "@/types/payments";

const ALL = "__all__";

/**
 * Filtro por cliente (só para a plataforma). Volta para a primeira página e
 * recarrega só a lista (`prop`).
 */
export function MerchantFilter({ prop, value, merchants }: { prop: string; value?: string; merchants: Ref[] }) {
  const { t } = useTranslation();

  const apply = (merchantId: string) => {
    const params = new URLSearchParams(window.location.search);
    params.delete("cursor");
    if (merchantId === ALL) params.delete("merchant_id");
    else params.set("merchant_id", merchantId);
    router.get(`${window.location.pathname}?${params}`, {}, { only: [prop, "filters"], preserveState: true });
  };

  return (
    <Select value={value ?? ALL} onValueChange={apply}>
      <SelectTrigger className="w-56" aria-label={t("common.merchant")} data-testid="filter-merchant">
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
  );
}
