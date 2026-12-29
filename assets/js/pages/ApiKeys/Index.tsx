import { Deferred, router, usePage } from "@inertiajs/react";
import { Ban } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { CursorPagination } from "@/components/cursor-pagination";
import { DataTable, type Column } from "@/components/data-table";
import { ApiKeyFormDialog } from "@/components/integration/api-key-form-dialog";
import { MerchantFilter } from "@/components/integration/merchant-filter";
import { SecretDialog } from "@/components/integration/secret-dialog";
import { ModeBadge } from "@/components/mode-badge";
import { PageHeader } from "@/components/page-header";
import { SearchInput } from "@/components/search-input";
import { RowActions } from "@/components/row-actions";
import { Badge } from "@/components/ui/badge";
import { useCan } from "@/hooks/use-can";
import { formatDateTime } from "@/lib/format";
import type { Page } from "@/types";
import type { ApiKey } from "@/types/integration";
import type { Ref } from "@/types/payments";

interface Props {
  revealedSecret: string | null;
  permissionsCatalog: string[];
  filters: Record<string, string | undefined>;
  merchants?: Ref[];
  apiKeys?: Page<ApiKey>;
}

export default function ApiKeysIndex({ revealedSecret, permissionsCatalog, filters, merchants, apiKeys }: Props) {
  const { t } = useTranslation();
  const can = useCan();
  const platform = usePage().props.auth.scope === "platform";
  const canManage = can("api_keys.manage");

  const columns: Column<ApiKey>[] = [
    {
      key: "name",
      header: t("integration.apiKeys.fields.name"),
      cell: (row) => (
        <div className="space-y-0.5">
          <div className="font-medium">{row.name}</div>
          <div className="font-mono text-xs text-muted-foreground">{row.prefix}…</div>
        </div>
      ),
    },
    ...(platform
      ? [{ key: "merchant", header: t("common.merchant"), cell: (row: ApiKey) => row.merchant.name }]
      : []),
    {
      key: "mode",
      header: t("common.mode"),
      cell: (row) => <ModeBadge mode={row.mode} />,
    },
    {
      key: "permissions",
      header: t("integration.apiKeys.fields.permissions"),
      cell: (row) => (
        <div className="flex max-w-xs flex-wrap gap-1">
          {row.permissions.map((permission) => (
            <Badge key={permission} variant="secondary">
              {t(`integration.permissions.${permission}`, { defaultValue: permission })}
            </Badge>
          ))}
        </div>
      ),
    },
    {
      key: "lastUsedAt",
      header: t("integration.apiKeys.fields.lastUsedAt"),
      cell: (row) => (row.lastUsedAt ? formatDateTime(row.lastUsedAt) : t("integration.apiKeys.neverUsed")),
    },
    { key: "createdAt", header: t("common.createdAt"), cell: (row) => formatDateTime(row.createdAt) },
    {
      key: "status",
      header: t("common.status"),
      cell: (row) =>
        row.revokedAt ? (
          <Badge
            variant="destructive"
            title={`${t("integration.apiKeys.fields.revokedAt")}: ${formatDateTime(row.revokedAt)}`}
          >
            {t("integration.apiKeys.revoked")}
          </Badge>
        ) : (
          <Badge>{t("common.active")}</Badge>
        ),
    },
    ...(canManage
      ? [
          {
            key: "actions",
            header: "",
            className: "w-12 text-right",
            cell: (row: ApiKey) => (
              <RowActions
                label={t("integration.apiKeys.actionsFor", { name: row.name })}
                testId={`api-key-actions-${row.name}`}
                actions={[
                  {
                    label: t("integration.apiKeys.revoke.action"),
                    icon: Ban,
                    destructive: true,
                    visible: !row.revokedAt,
                    confirm: {
                      title: t("integration.apiKeys.revoke.title", { name: row.name }),
                      description: t("integration.apiKeys.revoke.description"),
                      confirmLabel: t("integration.apiKeys.revoke.action"),
                    },
                    onSelect: () =>
                      router.post(
                        `/api-keys/${row.id}/revoke`,
                        {},
                        {
                          preserveScroll: true,
                          onSuccess: () => toast.success(t("integration.apiKeys.revoke.success")),
                          onError: (errors) => toast.error(Object.values(errors)[0]),
                        },
                      ),
                  },
                ]}
              />
            ),
          },
        ]
      : []),
  ];

  return (
    <>
      <PageHeader
        title={t("integration.apiKeys.title")}
        description={t("integration.apiKeys.description")}
        actions={
          canManage && (
            <ApiKeyFormDialog permissionsCatalog={permissionsCatalog} merchants={merchants} platform={platform} />
          )
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput value={filters.q} only={["apiKeys"]} placeholder={t("integration.searchApiKeys")} />
        <MerchantFilter value={filters.merchantId} merchants={merchants} only={["apiKeys"]} />
      </div>
      <Deferred data="apiKeys" fallback={<DataTable columns={columns} rowKey={(row) => row.id} />}>
        <DataTable columns={columns} rows={apiKeys?.data} rowKey={(row) => row.id} />
      </Deferred>
      <CursorPagination page={apiKeys} prop="apiKeys" />
      <SecretDialog
        secret={revealedSecret}
        title={t("integration.apiKeys.secret.title")}
        description={t("integration.apiKeys.secret.description")}
        warning={t("integration.apiKeys.secret.warning")}
      />
    </>
  );
}
