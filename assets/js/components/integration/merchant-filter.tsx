import { router } from "@inertiajs/react";
import { useTranslation } from "react-i18next";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Ref } from "@/types/payments";

const ALL = "__all__";

/**
 * Filtro de cliente (só aparece para a plataforma, que recebe `merchants`).
 * Volta para a primeira página e recarrega só as props `only`.
 */
export function MerchantFilter({
  value,
  merchants,
  only,
}: {
  value?: string;
  merchants?: Ref[];
  only: string[];
}) {
  const { t } = useTranslation();
  if (!merchants || merchants.length === 0) return null;

  const apply = (merchantId: string) => {
    const params = new URLSearchParams(window.location.search);
    params.delete("cursor");
    if (merchantId === ALL) params.delete("merchant_id");
    else params.set("merchant_id", merchantId);
    router.get(`${window.location.pathname}?${params}`, {}, { only: [...only, "filters"], preserveState: true });
  };

  return (
    <div className="flex flex-wrap gap-2">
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
    </div>
  );
}
