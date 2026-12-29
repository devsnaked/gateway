import { useCallback } from "react";
import { useTranslation } from "react-i18next";

import { Badge } from "@/components/ui/badge";
import type { RoleRef } from "@/types/access";

/** Nome do papel no idioma atual: papéis de sistema são traduzidos pela `key`. */
export function useRoleName() {
  const { t } = useTranslation();
  return useCallback(
    (role: Pick<RoleRef, "key" | "name">) =>
      role.key ? t(`access.systemRoles.${role.key}.name`, { defaultValue: role.name }) : role.name,
    [t],
  );
}

/** Descrição do papel: a de sistema vem das traduções, a personalizada do cadastro. */
export function useRoleDescription() {
  const { t } = useTranslation();
  return useCallback(
    (role: Pick<RoleRef, "key"> & { description: string | null }) =>
      role.key
        ? t(`access.systemRoles.${role.key}.description`, { defaultValue: role.description ?? "" })
        : role.description,
    [t],
  );
}

/** Badge com o nome do papel e outro com o escopo. */
export function RoleBadges({ role }: { role: RoleRef }) {
  const { t } = useTranslation();
  const roleName = useRoleName();

  return (
    <div className="flex flex-wrap items-center gap-1">
      <Badge variant="secondary">{roleName(role)}</Badge>
      <Badge variant="outline">{t(`scope.${role.scope}`)}</Badge>
    </div>
  );
}
