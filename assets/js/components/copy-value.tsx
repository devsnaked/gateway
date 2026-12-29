import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/** Valor em fonte mono com botão de copiar (IDs, txid, end-to-end). */
export function CopyValue({ value }: { value: string | null | undefined }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  if (!value) return <>—</>;

  const copy = async () => {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    toast.success(t("common.copied"));
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <span className="inline-flex max-w-full items-center gap-1">
      <span className="truncate font-mono text-xs">{value}</span>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="icon" className="size-6 shrink-0" onClick={copy} aria-label={t("common.copy")}>
            {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{t("common.copy")}</TooltipContent>
      </Tooltip>
    </span>
  );
}
