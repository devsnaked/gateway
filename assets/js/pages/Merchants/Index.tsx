import { Deferred, router } from "@inertiajs/react";
import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";

import { CursorPagination } from "@/components/cursor-pagination";
import { DataTable, type Column } from "@/components/data-table";
import { formatDocument } from "@/components/merchants/format";
import { MerchantFormDialog } from "@/components/merchants/merchant-form-dialog";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { useCan } from "@/hooks/use-can";
import { formatDateTime } from "@/lib/format";
import type { Page } from "@/types";
import type { MerchantRow } from "@/types/merchants";

export default function MerchantsIndex({ merchants }: { merchants?: Page<MerchantRow> }) {
  const { t } = useTranslation();
  const can = useCan();

  const columns: Column<MerchantRow>[] = [
    { key: "name", header: t("merchants.fields.name"), cell: (row) => row.name },
    { key: "document", header: t("merchants.fields.document"), cell: (row) => formatDocument(row.document) },
    { key: "email", header: t("merchants.fields.email"), cell: (row) => row.email },
    { key: "status", header: t("common.status"), cell: (row) => <StatusBadge status={row.status} /> },
    { key: "users", header: t("merchants.fields.users"), className: "text-right", cell: (row) => row.usersCount },
    { key: "apiKeys", header: t("merchants.fields.apiKeys"), className: "text-right", cell: (row) => row.apiKeysCount },
    { key: "createdAt", header: t("common.createdAt"), cell: (row) => formatDateTime(row.createdAt) },
  ];

  return (
    <>
      <PageHeader
        title={t("merchants.title")}
        description={t("merchants.description")}
        actions={
          can("merchants.manage") && (
            <MerchantFormDialog
              trigger={
                <Button>
                  <Plus />
                  {t("merchants.new")}
                </Button>
              }
            />
          )
        }
      />
      <Deferred data="merchants" fallback={<DataTable columns={columns} rowKey={(row) => row.id} />}>
        <DataTable
          columns={columns}
          rows={merchants?.data}
          rowKey={(row) => row.id}
          onRowClick={(row) => router.visit(`/merchants/${row.id}`)}
        />
      </Deferred>
      <CursorPagination page={merchants} prop="merchants" />
    </>
  );
}
