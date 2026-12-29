import { Deferred, router } from "@inertiajs/react";
import { useTranslation } from "react-i18next";

import { CursorPagination } from "@/components/cursor-pagination";
import { DataTable, type Column } from "@/components/data-table";
import { ListFilters } from "@/components/list-filters";
import { ModeBadge } from "@/components/mode-badge";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { formatDateTime, formatMoney } from "@/lib/format";
import type { Page } from "@/types";
import type { Charge, Ref } from "@/types/payments";

const STATUSES = ["pending", "paid", "expired", "failed", "refunded"];

interface Props {
  filters: Record<string, string | undefined>;
  merchants?: Ref[];
  charges?: Page<Charge>;
}

export default function ChargesIndex({ filters, merchants, charges }: Props) {
  const { t } = useTranslation();

  const columns: Column<Charge>[] = [
    {
      key: "createdAt",
      header: t("common.createdAt"),
      cell: (row) => <span className="text-muted-foreground tabular-nums">{formatDateTime(row.createdAt)}</span>,
    },
    { key: "merchant", header: t("common.merchant"), cell: (row) => <span className="font-medium">{row.merchant.name}</span> },
    { key: "externalId", header: t("payments.fields.externalId"), cell: (row) => row.externalId ?? "—" },
    {
      key: "mode",
      header: t("common.mode"),
      cell: (row) => <ModeBadge mode={row.mode} />,
    },
    { key: "status", header: t("common.status"), cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: "amount",
      header: t("common.amount"),
      className: "text-right",
      cell: (row) => <span className="font-medium tabular-nums">{formatMoney(row.amountCents)}</span>,
    },
  ];

  return (
    <>
      <PageHeader title={t("payments.charges.title")} description={t("payments.charges.description")} />
      <ListFilters
        prop="charges"
        filters={filters}
        statuses={STATUSES}
        merchants={merchants}
        search={{ placeholder: t("payments.searchCharges") }}
      />
      <Deferred data="charges" fallback={<DataTable columns={columns} rowKey={(row) => row.id} />}>
        <DataTable
          columns={columns}
          rows={charges?.data}
          rowKey={(row) => row.id}
          onRowClick={(row) => router.visit(`/charges/${row.id}`)}
        />
      </Deferred>
      <CursorPagination page={charges} prop="charges" />
    </>
  );
}
