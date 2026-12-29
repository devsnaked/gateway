import { Deferred, Link, router, usePage } from "@inertiajs/react";
import { ArrowDownToLine, ArrowUpFromLine, TriangleAlert, type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { DataTable, type Column } from "@/components/data-table";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime, formatMoney } from "@/lib/format";
import type { Charge, Payout } from "@/types/payments";

interface Totals {
  count: number;
  doneCount: number;
  doneAmountCents: number;
  failedCount: number;
}

interface Props {
  periodDays: number;
  stats?: { charges: Totals | null; payouts: Totals | null };
  recent?: { charges: Charge[] | null; payouts: Payout[] | null };
}

function StatCard({ title, icon: Icon, value, detail }: { title: string; icon: LucideIcon; value?: string; detail?: string }) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardDescription>{title}</CardDescription>
        <Icon className="size-4 text-muted-foreground" />
      </CardHeader>
      <CardContent className="space-y-1">
        {value === undefined ? (
          <>
            <Skeleton className="h-7 w-32" />
            <Skeleton className="h-3 w-40" />
          </>
        ) : (
          <>
            <div className="text-2xl font-semibold" data-testid={`stat-${title}`}>
              {value}
            </div>
            <p className="text-xs text-muted-foreground">{detail}</p>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export default function DashboardIndex({ periodDays, stats, recent }: Props) {
  const { t } = useTranslation();
  const { auth } = usePage().props;
  const user = auth.user!;

  const chargeColumns: Column<Charge>[] = [
    { key: "createdAt", header: t("common.createdAt"), cell: (row) => formatDateTime(row.createdAt) },
    { key: "merchant", header: t("common.merchant"), cell: (row) => row.merchant.name },
    { key: "status", header: t("common.status"), cell: (row) => <StatusBadge status={row.status} /> },
    { key: "amount", header: t("common.amount"), className: "text-right", cell: (row) => formatMoney(row.amountCents) },
  ];

  const payoutColumns: Column<Payout>[] = [
    { key: "createdAt", header: t("common.createdAt"), cell: (row) => formatDateTime(row.createdAt) },
    { key: "merchant", header: t("common.merchant"), cell: (row) => row.merchant.name },
    { key: "status", header: t("common.status"), cell: (row) => <StatusBadge status={row.status} /> },
    { key: "amount", header: t("common.amount"), className: "text-right", cell: (row) => formatMoney(row.amountCents) },
  ];

  const charges = stats?.charges;
  const payouts = stats?.payouts;

  return (
    <>
      <PageHeader
        title={t("dashboard.welcome", { name: user.name })}
        description={`${t("dashboard.role", { role: user.role.name, scope: auth.scope ? t(`scope.${auth.scope}`) : "" })} ${t("dashboard.period", { days: periodDays })}.`}
      />
      <span data-testid="welcome" className="sr-only">
        {t("dashboard.welcome", { name: user.name })}
      </span>

      <Deferred
        data="stats"
        fallback={
          <div className="grid gap-4 md:grid-cols-3">
            <StatCard title={t("dashboard.chargesPaid")} icon={ArrowDownToLine} />
            <StatCard title={t("dashboard.payoutsDone")} icon={ArrowUpFromLine} />
            <StatCard title={t("dashboard.failures")} icon={TriangleAlert} />
          </div>
        }
      >
        <div className="grid gap-4 md:grid-cols-3">
          {charges && (
            <StatCard
              title={t("dashboard.chargesPaid")}
              icon={ArrowDownToLine}
              value={formatMoney(charges.doneAmountCents)}
              detail={t("dashboard.chargesCount", { count: charges.doneCount, total: charges.count })}
            />
          )}
          {payouts && (
            <StatCard
              title={t("dashboard.payoutsDone")}
              icon={ArrowUpFromLine}
              value={formatMoney(payouts.doneAmountCents)}
              detail={t("dashboard.payoutsCount", { count: payouts.doneCount, total: payouts.count })}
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

      <div className="grid gap-6 xl:grid-cols-2">
        {recent?.charges !== null && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>{t("dashboard.recentCharges")}</CardTitle>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/charges">{t("dashboard.seeAll")}</Link>
              </Button>
            </CardHeader>
            <CardContent>
              <Deferred data="recent" fallback={<DataTable columns={chargeColumns} rowKey={(row) => row.id} />}>
                <DataTable
                  columns={chargeColumns}
                  rows={recent?.charges ?? undefined}
                  rowKey={(row) => row.id}
                  onRowClick={(row) => router.visit(`/charges/${row.id}`)}
                />
              </Deferred>
            </CardContent>
          </Card>
        )}
        {recent?.payouts !== null && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>{t("dashboard.recentPayouts")}</CardTitle>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/payouts">{t("dashboard.seeAll")}</Link>
              </Button>
            </CardHeader>
            <CardContent>
              <Deferred data="recent" fallback={<DataTable columns={payoutColumns} rowKey={(row) => row.id} />}>
                <DataTable
                  columns={payoutColumns}
                  rows={recent?.payouts ?? undefined}
                  rowKey={(row) => row.id}
                  onRowClick={(row) => router.visit(`/payouts/${row.id}`)}
                />
              </Deferred>
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
