import { Deferred, Link } from "@inertiajs/react";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { CopyValue } from "@/components/copy-value";
import { DetailList } from "@/components/detail-list";
import { ModeBadge } from "@/components/mode-badge";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTime, formatMoney } from "@/lib/format";
import type { Payout } from "@/types/payments";

export default function PayoutShow({ payout }: { id: string; payout?: Payout }) {
  const { t } = useTranslation();

  const details = (p: Payout): [string, ReactNode][] => [
    [t("payments.fields.id"), <CopyValue value={p.id} />],
    [t("common.merchant"), p.merchant.name],
    [t("common.mode"), <ModeBadge mode={p.mode} />],
    [t("common.status"), <StatusBadge status={p.status} />],
    [t("common.amount"), formatMoney(p.amountCents)],
    [t("payments.fields.fee"), formatMoney(p.feeCents)],
    [t("payments.fields.keyType"), t(`payments.keyTypes.${p.keyType}`)],
    [t("payments.fields.key"), p.key],
    [t("payments.fields.receiver"), p.receiver ? `${p.receiver.name ?? ""} ${p.receiver.document ?? ""}`.trim() : null],
    [t("payments.fields.externalId"), <CopyValue value={p.externalId} />],
    [t("payments.fields.description"), p.description],
    [t("payments.fields.endToEnd"), <CopyValue value={p.endToEndId} />],
    [t("common.createdAt"), formatDateTime(p.createdAt)],
    [t("payments.fields.completedAt"), formatDateTime(p.completedAt)],
    [t("payments.fields.failureCode"), p.failureCode],
    [t("payments.fields.failureReason"), p.failureReason],
    ...(p.provider ? ([[t("payments.fields.provider"), `${p.provider.name} · ${t(`providers.environments.${p.provider.environment}`)}`]] as [string, string][]) : []),
  ];

  return (
    <>
      <PageHeader
        title={t("payments.payouts.show")}
        actions={
          <Button variant="outline" asChild>
            <Link href="/payouts">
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
          <Deferred data="payout" fallback={<DetailList />}>
            <DetailList items={payout && details(payout)} />
          </Deferred>
        </CardContent>
      </Card>
    </>
  );
}
