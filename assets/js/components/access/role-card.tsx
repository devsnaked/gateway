import { router } from "@inertiajs/react";
import { Eye, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { RoleEditorDialog } from "@/components/access/role-editor-dialog";
import { useRoleDescription, useRoleName } from "@/components/access/role-label";
import { toastErrors } from "@/components/access/toast-errors";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { CatalogEntry, Role } from "@/types/access";

/**
 * Cartão de um papel. Papéis de sistema (ou sem `roles.manage`) só abrem o
 * editor em modo leitura; os personalizados podem ser editados e excluídos.
 */
export function RoleCard({ role, catalog, manage }: { role: Role; catalog: CatalogEntry[]; manage: boolean }) {
  const { t } = useTranslation();
  const roleName = useRoleName();
  const roleDescription = useRoleDescription();
  const [open, setOpen] = useState(false);
  const editable = manage && !role.system;
  const name = roleName(role);

  const destroy = () =>
    router.delete(`/roles/${role.id}`, {
      preserveScroll: true,
      only: ["roles"],
      onSuccess: () => toast.success(t("access.roles.deleted")),
      onError: toastErrors,
    });

  return (
    <Card data-testid={`role-${role.name}`}>
      <CardHeader>
        <CardTitle>{name}</CardTitle>
        <CardDescription>{roleDescription(role) || t("access.roles.noDescription")}</CardDescription>
        <CardAction className="flex flex-wrap justify-end gap-1">
          {role.system && <Badge>{t("access.roles.system")}</Badge>}
          <Badge variant="outline">{t(`scope.${role.scope}`)}</Badge>
        </CardAction>
      </CardHeader>
      <CardFooter className="mt-auto flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm text-muted-foreground">
          {t("access.roles.permissionsCount", { count: role.permissions.length })} ·{" "}
          {t("access.roles.usersCount", { count: role.usersCount })}
        </span>
        <div className="flex gap-1">
          {editable ? (
            <>
              <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
                <Pencil />
                {t("common.edit")}
              </Button>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="ghost" size="sm" aria-label={`${t("common.delete")} ${name}`}>
                    <Trash2 />
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>{t("access.roles.deleteTitle", { name })}</AlertDialogTitle>
                    <AlertDialogDescription>
                      {role.usersCount > 0 ? t("access.roles.deleteInUse") : t("access.roles.deleteDescription")}
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
                    <AlertDialogAction variant="destructive" onClick={destroy}>
                      {t("common.delete")}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </>
          ) : (
            <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
              <Eye />
              {t("access.roles.view")}
            </Button>
          )}
        </div>
      </CardFooter>
      <RoleEditorDialog open={open} onOpenChange={setOpen} role={role} catalog={catalog} readOnly={!editable} />
    </Card>
  );
}

/** Esqueleto do cartão enquanto os papéis chegam. */
export function RoleCardSkeleton() {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-4 w-56" />
      </CardHeader>
      <CardFooter className="justify-between">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-8 w-20" />
      </CardFooter>
    </Card>
  );
}
