import { Deferred, router } from "@inertiajs/react";
import { useTranslation } from "react-i18next";

import { CursorPagination } from "@/components/cursor-pagination";
import { DataTable, type Column } from "@/components/data-table";
import { ListFilters } from "@/components/list-filters";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Badge } from "@/components/ui/badge";
import { formatDateTime, formatMoney } from "@/lib/format";
import type { Page } from "@/types";
import type { Payout, Ref } from "@/types/payments";

const STATUSES = ["created", "authorized", "processing", "completed", "failed", "returned"];

interface Props {
  filters: Record<string, string | undefined>;
  merchants?: Ref[];
  payouts?: Page<Payout>;
}

export default function PayoutsIndex({ filters, merchants, payouts }: Props) {
  const { t } = useTranslation();

  const columns: Column<Payout>[] = [
    { key: "createdAt", header: t("common.createdAt"), cell: (row) => formatDateTime(row.createdAt) },
    { key: "merchant", header: t("common.merchant"), cell: (row) => row.merchant.name },
    {
      key: "key",
      header: t("payments.fields.key"),
      cell: (row) => `${t(`payments.keyTypes.${row.keyType}`)} · ${row.key}`,
    },
    {
      key: "mode",
      header: t("common.mode"),
      cell: (row) => <Badge variant="outline">{t(`mode.${row.mode}`)}</Badge>,
    },
    { key: "status", header: t("common.status"), cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: "amount",
      header: t("common.amount"),
      className: "text-right",
      cell: (row) => formatMoney(row.amountCents),
    },
  ];

  return (
    <>
      <PageHeader title={t("payments.payouts.title")} description={t("payments.payouts.description")} />
      <ListFilters prop="payouts" filters={filters} statuses={STATUSES} merchants={merchants} />
      <Deferred data="payouts" fallback={<DataTable columns={columns} rowKey={(row) => row.id} />}>
        <DataTable
          columns={columns}
          rows={payouts?.data}
          rowKey={(row) => row.id}
          onRowClick={(row) => router.visit(`/payouts/${row.id}`)}
        />
      </Deferred>
      <CursorPagination page={payouts} prop="payouts" />
    </>
  );
}
