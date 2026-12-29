import { useTranslation } from "react-i18next";

import { Badge } from "@/components/ui/badge";

const VARIANT: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  paid: "default",
  completed: "default",
  delivered: "default",
  active: "default",
  pending: "secondary",
  created: "secondary",
  authorized: "secondary",
  processing: "secondary",
  expired: "outline",
  refunded: "outline",
  returned: "outline",
  failed: "destructive",
  suspended: "destructive",
};

/** Status traduzido (`status.*`) com cor por gravidade. */
export function StatusBadge({ status }: { status: string }) {
  const { t } = useTranslation();
  return <Badge variant={VARIANT[status] ?? "secondary"}>{t(`status.${status}`)}</Badge>;
}
