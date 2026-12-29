import { Deferred } from "@inertiajs/react";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { RoleCard, RoleCardSkeleton } from "@/components/access/role-card";
import { RoleEditorDialog } from "@/components/access/role-editor-dialog";
import { PageHeader } from "@/components/page-header";
import { SearchInput } from "@/components/search-input";
import { Button } from "@/components/ui/button";
import { useCan } from "@/hooks/use-can";
import type { CatalogEntry, Role } from "@/types/access";

interface Props {
  filters: { q?: string };
  catalog: CatalogEntry[];
  roles?: Role[];
}

export default function RolesIndex({ filters, catalog, roles }: Props) {
  const { t } = useTranslation();
  const can = useCan();
  const manage = can("roles.manage");
  const [creating, setCreating] = useState(false);

  return (
    <>
      <PageHeader
        title={t("access.roles.title")}
        description={t("access.roles.description")}
        actions={
          manage && (
            <Button onClick={() => setCreating(true)}>
              <Plus />
              {t("access.roles.new")}
            </Button>
          )
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput value={filters.q} only={["roles"]} placeholder={t("access.searchRoles")} />
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Deferred
          data="roles"
          fallback={Array.from({ length: 6 }, (_, index) => (
            <RoleCardSkeleton key={index} />
          ))}
        >
          {roles?.map((role) => <RoleCard key={role.id} role={role} catalog={catalog} manage={manage} />)}
        </Deferred>
      </div>
      {manage && <RoleEditorDialog open={creating} onOpenChange={setCreating} catalog={catalog} />}
    </>
  );
}
