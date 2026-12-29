import { Deferred, usePage } from "@inertiajs/react";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { MerchantFilter } from "@/components/access/merchant-filter";
import { RoleBadges } from "@/components/access/role-label";
import { UserFormDialog } from "@/components/access/user-form-dialog";
import { UserActiveSwitch, UserRowActions } from "@/components/access/user-row-actions";
import { CursorPagination } from "@/components/cursor-pagination";
import { DataTable, type Column } from "@/components/data-table";
import { PageHeader } from "@/components/page-header";
import { SearchInput } from "@/components/search-input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useCan } from "@/hooks/use-can";
import { formatDateTime } from "@/lib/format";
import type { Page } from "@/types";
import type { AccessUser, RoleRef } from "@/types/access";
import type { Ref } from "@/types/payments";

interface Props {
  filters: { merchantId?: string; q?: string };
  users?: Page<AccessUser>;
  roles?: RoleRef[];
  merchants?: Ref[];
}

export default function UsersIndex({ filters, users, roles, merchants }: Props) {
  const { t } = useTranslation();
  const can = useCan();
  const { auth } = usePage().props;
  const [creating, setCreating] = useState(false);
  const manage = can("users.manage");
  const platform = auth.scope === "platform";

  const columns: Column<AccessUser>[] = [
    {
      key: "name",
      header: t("access.users.fields.name"),
      cell: (row) => (
        <div className="grid">
          <span className="font-medium">
            {row.name}
            {row.id === auth.user?.id && (
              <span className="text-muted-foreground font-normal"> ({t("access.users.you")})</span>
            )}
          </span>
          <span className="text-muted-foreground text-xs">{row.email}</span>
        </div>
      ),
    },
    { key: "role", header: t("access.users.fields.role"), cell: (row) => <RoleBadges role={row.role} /> },
    ...(platform
      ? [{ key: "merchant", header: t("common.merchant"), cell: (row: AccessUser) => row.merchant?.name ?? "—" }]
      : []),
    {
      key: "active",
      header: t("common.status"),
      cell: (row) =>
        manage && row.id !== auth.user?.id ? (
          <UserActiveSwitch user={row} />
        ) : (
          <Badge variant={row.active ? "secondary" : "outline"}>
            {row.active ? t("common.active") : t("common.inactive")}
          </Badge>
        ),
    },
    { key: "createdAt", header: t("common.createdAt"), cell: (row) => formatDateTime(row.createdAt) },
    ...(manage
      ? [
          {
            key: "actions",
            header: "",
            className: "w-12 text-right",
            cell: (row: AccessUser) => <UserRowActions user={row} roles={roles} merchants={merchants} />,
          },
        ]
      : []),
  ];

  return (
    <>
      <PageHeader
        title={t("access.users.title")}
        description={t("access.users.description")}
        actions={
          manage && (
            <Button onClick={() => setCreating(true)}>
              <Plus />
              {t("access.users.new")}
            </Button>
          )
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput value={filters.q} only={["users"]} placeholder={t("access.searchUsers")} />
        {merchants && merchants.length > 0 && (
          <MerchantFilter prop="users" value={filters.merchantId} merchants={merchants} />
        )}
      </div>
      <Deferred data="users" fallback={<DataTable columns={columns} rowKey={(row) => row.id} />}>
        <DataTable columns={columns} rows={users?.data} rowKey={(row) => row.id} />
      </Deferred>
      <CursorPagination page={users} prop="users" />
      {manage && (
        <UserFormDialog open={creating} onOpenChange={setCreating} roles={roles} merchants={merchants} />
      )}
    </>
  );
}
