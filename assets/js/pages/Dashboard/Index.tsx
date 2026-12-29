import { Deferred, Link, router, usePage } from "@inertiajs/react";
import { ArrowDownToLine, ArrowRight, ArrowUpFromLine, Percent, TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";

import { StatCard } from "@/components/dashboard/stat-card";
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

/** Variação em relação ao período anterior; null quando não há base para comparar. */
const change = (totals: Totals) =>
  totals.previousDoneAmountCents > 0 ? totals.doneAmountCents / totals.previousDoneAmountCents - 1 : null;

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
  const withComparison = (detail: string, totals: Totals) =>
    change(totals) === null ? detail : `${detail} · ${t("dashboard.vsPrevious", { days: periodDays })}`;

  const statsFallback = (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {[ArrowDownToLine, ArrowUpFromLine, Percent, TriangleAlert].map((Icon, index) => (
        <StatCard key={index} title="" icon={Icon} />
      ))}
    </div>
  );

  const recentCard = (
    title: string,
    href: string,
    rows: (Charge | Payout)[] | null | undefined,
    base: string,
  ) => (
    <Card className="gap-4">
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle>{title}</CardTitle>
        <Button variant="ghost" size="sm" asChild>
          <Link href={href}>
            {t("dashboard.seeAll")}
            <ArrowRight />
          </Link>
        </Button>
      </CardHeader>
      <CardContent>
        <Deferred data="recent" fallback={<DataTable columns={columns()} rowKey={(row) => row.id} />}>
          <DataTable
            columns={columns()}
            rows={rows ?? undefined}
            rowKey={(row) => row.id}
            onRowClick={(row) => router.visit(`${base}/${row.id}`)}
          />
        </Deferred>
      </CardContent>
    </Card>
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
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {charges && (
            <StatCard
              title={t("dashboard.chargesPaid")}
              testId={`stat-${t("dashboard.chargesPaid")}`}
              icon={ArrowDownToLine}
              value={formatMoney(charges.doneAmountCents)}
              change={change(charges)}
              detail={withComparison(t("dashboard.chargesCount", { count: charges.doneCount, total: charges.count }), charges)}
            />
          )}
          {payouts && (
            <StatCard
              title={t("dashboard.payoutsDone")}
              testId={`stat-${t("dashboard.payoutsDone")}`}
              icon={ArrowUpFromLine}
              value={formatMoney(payouts.doneAmountCents)}
              change={change(payouts)}
              detail={withComparison(t("dashboard.payoutsCount", { count: payouts.doneCount, total: payouts.count }), payouts)}
            />
          )}
          {charges && (
            <StatCard
              title={t("dashboard.conversion")}
              icon={Percent}
              value={`${charges.count > 0 ? Math.round((charges.doneCount / charges.count) * 100) : 0}%`}
              detail={t("dashboard.conversionDetail")}
            />
          )}
          {(charges || payouts) && (
            <StatCard
              title={t("dashboard.failures")}
              icon={TriangleAlert}
              value={String((charges?.failedCount ?? 0) + (payouts?.failedCount ?? 0))}
              detail={t("dashboard.failuresCount", { charges: charges?.failedCount ?? 0, payouts: payouts?.failedCount ?? 0 })}
            />
          )}
        </div>
      </Deferred>

      {(canCharges || canPayouts) && (
        <Card>
          <CardHeader>
            <CardTitle>{t("dashboard.chartTitle")}</CardTitle>
            <CardDescription>{t("dashboard.chartDescription", { days: periodDays })}</CardDescription>
          </CardHeader>
          <CardContent>
            <Deferred data="series" fallback={<Skeleton className="h-72 w-full" />}>
              {series && <VolumeChart data={series} showCharges={canCharges} showPayouts={canPayouts} />}
            </Deferred>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        {canCharges && recentCard(t("dashboard.recentCharges"), "/charges", recent?.charges, "/charges")}
        {canPayouts && recentCard(t("dashboard.recentPayouts"), "/payouts", recent?.payouts, "/payouts")}
      </div>
    </>
  );
}
