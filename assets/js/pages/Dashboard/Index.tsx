import { Deferred, Link, router, usePage } from "@inertiajs/react";
import { ArrowRight } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Metric } from "@/components/dashboard/stat-card";
import { VolumeChart, type SeriesPoint } from "@/components/dashboard/volume-chart";
import { DataTable, type Column } from "@/components/data-table";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useCan } from "@/hooks/use-can";
import { formatDateTime, formatMoney } from "@/lib/format";
import type { Charge, Payout } from "@/types/payments";

interface Totals {
  count: number;
  doneCount: number;
  doneAmountCents: number;
  previousDoneAmountCents: number;
  failedCount: number;
}

interface Props {
  periodDays: number;
  stats?: { charges: Totals | null; payouts: Totals | null };
  series?: SeriesPoint[];
  recent?: { charges: Charge[] | null; payouts: Payout[] | null };
}

/**
 * Variação em relação ao período anterior; null sem base comparável (período
 * anterior vazio ou mais de 10x menor, em que o percentual só distrai).
 */
function change(totals: Totals) {
  if (totals.previousDoneAmountCents <= 0) return null;
  const value = totals.doneAmountCents / totals.previousDoneAmountCents - 1;
  return value > 9 ? null : value;
}

export default function DashboardIndex({ periodDays, stats, series, recent }: Props) {
  const { t } = useTranslation();
  const { auth } = usePage().props;
  const can = useCan();
  const user = auth.user!;
  const canCharges = can("charges.read");
  const canPayouts = can("payouts.read");

  const columns = <T extends Charge | Payout>(): Column<T>[] => [
    {
      key: "createdAt",
      header: t("common.createdAt"),
      cell: (row) => <span className="text-muted-foreground tabular-nums">{formatDateTime(row.createdAt)}</span>,
    },
    { key: "merchant", header: t("common.merchant"), cell: (row) => <span className="font-medium">{row.merchant.name}</span> },
    { key: "status", header: t("common.status"), cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: "amount",
      header: t("common.amount"),
      className: "text-right",
      cell: (row) => <span className="font-medium tabular-nums">{formatMoney(row.amountCents)}</span>,
    },
  ];

  const charges = stats?.charges;
  const payouts = stats?.payouts;

  const statsFallback = (
    <Card className="grid gap-0 divide-y py-0 sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-4 xl:divide-x">
      {[0, 1, 2, 3].map((index) => (
        <Metric key={index} title="" />
      ))}
    </Card>
  );

  const recentTable = (title: string, href: string, rows: (Charge | Payout)[] | null | undefined) => (
    <section className="min-w-0 space-y-2">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">{title}</h2>
        <Button variant="link" size="sm" className="h-auto px-0" asChild>
          <Link href={href}>
            {t("dashboard.seeAll")}
            <ArrowRight />
          </Link>
        </Button>
      </div>
      <Deferred data="recent" fallback={<DataTable columns={columns()} rowKey={(row) => row.id} />}>
        <DataTable
          columns={columns()}
          rows={rows ?? undefined}
          rowKey={(row) => row.id}
          onRowClick={(row) => router.visit(`${href}/${row.id}`)}
        />
      </Deferred>
    </section>
  );

  return (
    <>
      <PageHeader
        title={t("dashboard.welcome", { name: user.name })}
        description={`${t("dashboard.role", { role: user.role.name, scope: auth.scope ? t(`scope.${auth.scope}`) : "" })} ${t("dashboard.period", { days: periodDays })}.`}
      />
      <span data-testid="welcome" className="sr-only">
        {t("dashboard.welcome", { name: user.name })}
      </span>

      <Deferred data="stats" fallback={statsFallback}>
        <Card className="grid gap-0 divide-y py-0 sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-4 xl:divide-x">
          {charges && (
            <Metric
              title={t("dashboard.chargesPaid")}
              testId={`stat-${t("dashboard.chargesPaid")}`}
              value={formatMoney(charges.doneAmountCents)}
              change={change(charges)}
              changeLabel={t("dashboard.vsPrevious", { days: periodDays })}
              detail={t("dashboard.chargesCount", { count: charges.doneCount, total: charges.count })}
            />
          )}
          {payouts && (
            <Metric
              title={t("dashboard.payoutsDone")}
              testId={`stat-${t("dashboard.payoutsDone")}`}
              value={formatMoney(payouts.doneAmountCents)}
              change={change(payouts)}
              changeLabel={t("dashboard.vsPrevious", { days: periodDays })}
              detail={t("dashboard.payoutsCount", { count: payouts.doneCount, total: payouts.count })}
            />
          )}
          {charges && (
            <Metric
              title={t("dashboard.conversion")}
              value={`${charges.count > 0 ? Math.round((charges.doneCount / charges.count) * 100) : 0}%`}
              detail={t("dashboard.conversionDetail")}
            />
          )}
          {(charges || payouts) && (
            <Metric
              title={t("dashboard.failures")}
              value={String((charges?.failedCount ?? 0) + (payouts?.failedCount ?? 0))}
              detail={t("dashboard.failuresCount", { charges: charges?.failedCount ?? 0, payouts: payouts?.failedCount ?? 0 })}
            />
          )}
        </Card>
      </Deferred>

      {(canCharges || canPayouts) && (
        <Card>
          <CardHeader>
            <CardTitle>{t("dashboard.chartTitle")}</CardTitle>
            <CardDescription>{t("dashboard.chartDescription", { days: periodDays })}</CardDescription>
          </CardHeader>
          <CardContent>
            <Deferred data="series" fallback={<Skeleton className="h-60 w-full" />}>
              {series && <VolumeChart data={series} showCharges={canCharges} showPayouts={canPayouts} />}
            </Deferred>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        {canCharges && recentTable(t("dashboard.recentCharges"), "/charges", recent?.charges)}
        {canPayouts && recentTable(t("dashboard.recentPayouts"), "/payouts", recent?.payouts)}
      </div>
    </>
  );
}
