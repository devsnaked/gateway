import { Deferred, router } from "@inertiajs/react";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { DataTable, type Column } from "@/components/data-table";
import { PageHeader } from "@/components/page-header";
import { ActiveBadge, EnvironmentBadge, LastCheckBadge } from "@/components/providers/provider-badges";
import { ProviderFormDialog } from "@/components/providers/provider-form-dialog";
import { SearchInput } from "@/components/search-input";
import { Button } from "@/components/ui/button";
import { useCan } from "@/hooks/use-can";
import type { Provider, ProviderKind } from "@/types/providers";

interface Props {
  filters: { q?: string };
  kinds: ProviderKind[];
  providers?: Provider[];
}

export default function ProvidersIndex({ filters, kinds, providers }: Props) {
  const { t } = useTranslation();
  const can = useCan();
  const [creating, setCreating] = useState(false);

  const columns: Column<Provider>[] = [
    { key: "name", header: t("providers.fields.name"), cell: (row) => <span className="font-medium">{row.name}</span> },
    {
      key: "kind",
      header: t("providers.fields.kind"),
      cell: (row) => t(`providers.kinds.${row.kind}`, { defaultValue: row.kind }),
    },
    {
      key: "environment",
      header: t("providers.fields.environment"),
      cell: (row) => <EnvironmentBadge environment={row.environment} />,
    },
    { key: "active", header: t("common.status"), cell: (row) => <ActiveBadge active={row.active} /> },
    { key: "lastCheck", header: t("providers.fields.lastCheck"), cell: (row) => <LastCheckBadge provider={row} /> },
    {
      key: "routes",
      header: t("providers.fields.routesCount"),
      className: "text-right",
      cell: (row) => row.routesCount,
    },
  ];

  return (
    <>
      <PageHeader
        title={t("providers.title")}
        description={t("providers.description")}
        actions={
          can("providers.manage") && (
            <Button onClick={() => setCreating(true)}>
              <Plus />
              {t("providers.new")}
            </Button>
          )
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput value={filters.q} only={["providers"]} placeholder={t("providers.search")} />
      </div>
      <Deferred data="providers" fallback={<DataTable columns={columns} rowKey={(row) => row.id} />}>
        <DataTable
          columns={columns}
          rows={providers}
          rowKey={(row) => row.id}
          onRowClick={(row) => router.visit(`/providers/${row.id}`)}
        />
      </Deferred>
      {can("providers.manage") && <ProviderFormDialog open={creating} onOpenChange={setCreating} kinds={kinds} />}
    </>
  );
}
