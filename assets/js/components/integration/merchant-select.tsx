import { useTranslation } from "react-i18next";

import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Ref } from "@/types/payments";

/** Cliente dono do registro: só a plataforma escolhe (cliente usa o próprio). */
export function MerchantSelect({
  id,
  merchants,
  value,
  onChange,
  error,
}: {
  id: string;
  merchants?: Ref[];
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  const { t } = useTranslation();

  return (
    <Field data-invalid={Boolean(error)}>
      <FieldLabel htmlFor={id}>{t("common.merchant")}</FieldLabel>
      <Select value={value} onValueChange={onChange} disabled={!merchants}>
        <SelectTrigger id={id} className="w-full" aria-invalid={Boolean(error)}>
          <SelectValue placeholder={t("integration.selectMerchant")} />
        </SelectTrigger>
        <SelectContent>
          {merchants?.map((merchant) => (
            <SelectItem key={merchant.id} value={merchant.id}>
              {merchant.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {error && <FieldError>{error}</FieldError>}
    </Field>
  );
}
