import { Deferred, Link } from "@inertiajs/react";
import { ArrowLeft, Copy } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { CopyValue } from "@/components/copy-value";
import { DetailList } from "@/components/detail-list";
import { ModeBadge } from "@/components/mode-badge";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime, formatMoney } from "@/lib/format";
import type { Charge } from "@/types/payments";

export default function ChargeShow({ charge }: { id: string; charge?: Charge }) {
  const { t } = useTranslation();

  const copy = async (text: string) => {
    await navigator.clipboard.writeText(text);
    toast.success(t("common.copied"));
  };

  const details = (c: Charge): [string, React.ReactNode][] => [
    [t("payments.fields.id"), <CopyValue value={c.id} />],
    [t("common.merchant"), c.merchant.name],
    [t("common.mode"), <ModeBadge mode={c.mode} />],
    [t("common.status"), <StatusBadge status={c.status} />],
    [t("common.amount"), formatMoney(c.amountCents)],
    [t("payments.fields.paidAmount"), formatMoney(c.paidAmountCents)],
    [t("payments.fields.txid"), <CopyValue value={c.txid} />],
    [t("payments.fields.externalId"), <CopyValue value={c.externalId} />],
    [t("payments.fields.description"), c.description],
    [t("payments.fields.endToEnd"), <CopyValue value={c.endToEndId} />],
    [t("payments.fields.payer"), c.payer ? `${c.payer.name ?? ""} ${c.payer.document ?? ""}`.trim() : null],
    [t("payments.fields.payerInfo"), c.payerInfo ? `${c.payerInfo.name ?? ""} ${c.payerInfo.document ?? ""}`.trim() : null],
    [t("common.createdAt"), formatDateTime(c.createdAt)],
    [t("payments.fields.expiresAt"), formatDateTime(c.expiresAt)],
    [t("payments.fields.paidAt"), formatDateTime(c.paidAt)],
    [t("payments.fields.refundedAt"), formatDateTime(c.refundedAt)],
    [t("payments.fields.failureReason"), c.failureReason],
    ...(c.provider ? ([[t("payments.fields.provider"), `${c.provider.name} · ${t(`providers.environments.${c.provider.environment}`)}`]] as [string, string][]) : []),
  ];

  return (
    <>
      <PageHeader
        title={t("payments.charges.show")}
        actions={
          <Button variant="outline" asChild>
            <Link href="/charges">
              <ArrowLeft />
              {t("common.back")}
            </Link>
          </Button>
        }
      />
      <Card>
        <CardHeader>
          <CardTitle>{t("common.details")}</CardTitle>
        </CardHeader>
        <CardContent>
          <Deferred data="charge" fallback={<DetailList />}>
            <DetailList items={charge && details(charge)} />
          </Deferred>
        </CardContent>
      </Card>
      {charge?.pixCopyPaste && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>{t("payments.fields.pixCopyPaste")}</CardTitle>
            <Button variant="outline" size="sm" onClick={() => copy(charge.pixCopyPaste!)}>
              <Copy />
              {t("common.copy")}
            </Button>
          </CardHeader>
          <CardContent>
            <Textarea readOnly value={charge.pixCopyPaste} className="font-mono text-xs" rows={3} />
          </CardContent>
        </Card>
      )}
    </>
  );
}
