import { router } from "@inertiajs/react";
import { KeyRound, MoreHorizontal, Pencil } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { PasswordDialog } from "@/components/access/password-dialog";
import { toastErrors } from "@/components/access/toast-errors";
import { UserFormDialog } from "@/components/access/user-form-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/switch";
import type { AccessUser, RoleRef } from "@/types/access";
import type { Ref } from "@/types/payments";

/** Menu de ações da linha: editar e redefinir senha, cada um no seu Dialog. */
export function UserRowActions({
  user,
  roles,
  merchants,
}: {
  user: AccessUser;
  roles?: RoleRef[];
  merchants?: Ref[];
}) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [resetting, setResetting] = useState(false);

  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t("access.users.actionsFor", { name: user.name })}
            data-testid={`user-actions-${user.email}`}
          >
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setEditing(true)}>
            <Pencil />
            {t("common.edit")}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setResetting(true)}>
            <KeyRound />
            {t("access.users.resetPassword")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <UserFormDialog open={editing} onOpenChange={setEditing} user={user} roles={roles} merchants={merchants} />
      <PasswordDialog open={resetting} onOpenChange={setResetting} user={user} />
    </>
  );
}

/** Ativa/desativa o usuário direto na lista (PATCH só com `active`). */
export function UserActiveSwitch({ user }: { user: AccessUser }) {
  const { t } = useTranslation();
  const [pending, setPending] = useState(false);

  const toggle = (active: boolean) => {
    router.patch(
      `/users/${user.id}`,
      { active },
      {
        preserveScroll: true,
        only: ["users", "filters"],
        onStart: () => setPending(true),
        onFinish: () => setPending(false),
        onSuccess: () => toast.success(t(active ? "access.users.activated" : "access.users.deactivated")),
        onError: toastErrors,
      },
    );
  };

  return (
    <Switch
      checked={user.active}
      disabled={pending}
      onCheckedChange={toggle}
      aria-label={t("access.users.activeFor", { name: user.name })}
    />
  );
}
