import { useForm } from "@inertiajs/react";
import { Loader2 } from "lucide-react";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { useRoleDescription, useRoleName } from "@/components/access/role-label";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import type { Scope } from "@/types";
import type { CatalogEntry, Role } from "@/types/access";

const SCOPES: Scope[] = ["platform", "merchant"];

type RoleForm = { name: string; description: string; scope: Scope; permissions: string[] };

const initialData = (role?: Role): RoleForm => ({
  name: role?.name ?? "",
  description: role?.description ?? "",
  scope: role?.scope ?? "merchant",
  permissions: role?.permissions ?? [],
});

/** Catálogo agrupado por área (prefixo da permissão), na ordem do catálogo. */
function groupByArea(catalog: CatalogEntry[]) {
  const groups = new Map<string, CatalogEntry[]>();
  for (const entry of catalog) {
    const area = entry.name.split(".")[0];
    groups.set(area, [...(groups.get(area) ?? []), entry]);
  }
  return [...groups.entries()];
}

/**
 * Editor de papel num Dialog: criação (sem `role`), edição ou só leitura
 * (papéis de sistema ou sem `roles.manage`). As permissões que não cabem no
 * escopo escolhido ficam desabilitadas; o escopo só é escolhido na criação.
 */
export function RoleEditorDialog({
  open,
  onOpenChange,
  role,
  catalog,
  readOnly = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role?: Role;
  catalog: CatalogEntry[];
  readOnly?: boolean;
}) {
  const { t } = useTranslation();
  const roleName = useRoleName();
  const roleDescription = useRoleDescription();
  const form = useForm<RoleForm>(initialData(role));
  const errors = form.errors as Record<string, string | undefined>;

  useEffect(() => {
    if (open) {
      form.setData(initialData(role));
      form.clearErrors();
    }
    // Recarrega o formulário a cada abertura, com os dados mais recentes do papel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const changeScope = (scope: Scope) => {
    const inScope = new Set(catalog.filter((entry) => entry.scopes.includes(scope)).map((entry) => entry.name));
    form.setData((data) => ({ ...data, scope, permissions: data.permissions.filter((name) => inScope.has(name)) }));
  };

  const toggle = (name: string, checked: boolean) => {
    form.setData((data) => ({
      ...data,
      permissions: checked
        ? catalog.map((entry) => entry.name).filter((item) => item === name || data.permissions.includes(item))
        : data.permissions.filter((item) => item !== name),
    }));
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const options = {
      // Recarga parcial: os cartões (e este Dialog) continuam montados, inclusive com erros.
      preserveScroll: true,
      only: ["roles"],
      onSuccess: () => {
        toast.success(t(role ? "access.roles.updated" : "access.roles.created"));
        onOpenChange(false);
      },
    };

    if (role) form.patch(`/roles/${role.id}`, options);
    else form.post("/roles", options);
  };

  const title = readOnly ? (role ? roleName(role) : "") : role ? t("access.roles.edit") : t("access.roles.new");
  const description = readOnly
    ? t("access.roles.viewDescription")
    : role
      ? t("access.roles.editDescription")
      : t("access.roles.newDescription");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <form onSubmit={submit} className="grid gap-6">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>

          <FieldGroup>
            {readOnly && role ? (
              <div className="grid gap-2">
                <div className="flex flex-wrap gap-1">
                  {role.system && <Badge>{t("access.roles.system")}</Badge>}
                  <Badge variant="outline">{t(`scope.${role.scope}`)}</Badge>
                </div>
                <p className="text-sm text-muted-foreground">{roleDescription(role) || t("access.roles.noDescription")}</p>
              </div>
            ) : (
              <>
                <Field data-invalid={Boolean(errors.name)}>
                  <FieldLabel htmlFor="role-name">{t("access.roles.fields.name")}</FieldLabel>
                  <Input
                    id="role-name"
                    required
                    value={form.data.name}
                    onChange={(event) => form.setData("name", event.target.value)}
                    aria-invalid={Boolean(errors.name)}
                  />
                  {errors.name && <FieldError>{errors.name}</FieldError>}
                </Field>

                <Field data-invalid={Boolean(errors.description)}>
                  <FieldLabel htmlFor="role-description">{t("access.roles.fields.description")}</FieldLabel>
                  <Textarea
                    id="role-description"
                    rows={2}
                    value={form.data.description}
                    onChange={(event) => form.setData("description", event.target.value)}
                    aria-invalid={Boolean(errors.description)}
                  />
                  {errors.description && <FieldError>{errors.description}</FieldError>}
                </Field>

                {role ? (
                  <Field>
                    <FieldLabel>{t("access.roles.fields.scope")}</FieldLabel>
                    <div>
                      <Badge variant="outline">{t(`scope.${role.scope}`)}</Badge>
                    </div>
                  </Field>
                ) : (
                  <FieldSet data-invalid={Boolean(errors.scope)}>
                    <FieldLegend variant="label">{t("access.roles.fields.scope")}</FieldLegend>
                    <FieldDescription>{t("access.roles.fields.scopeHint")}</FieldDescription>
                    <RadioGroup
                      value={form.data.scope}
                      onValueChange={(value) => changeScope(value as Scope)}
                      className="grid gap-3 sm:grid-cols-2"
                    >
                      {SCOPES.map((scope) => (
                        <Field key={scope} orientation="horizontal">
                          <RadioGroupItem id={`role-scope-${scope}`} value={scope} />
                          <FieldContent>
                            <FieldLabel htmlFor={`role-scope-${scope}`}>{t(`scope.${scope}`)}</FieldLabel>
                            <FieldDescription>{t(`access.roles.fields.${scope}Description`)}</FieldDescription>
                          </FieldContent>
                        </Field>
                      ))}
                    </RadioGroup>
                    {errors.scope && <FieldError>{errors.scope}</FieldError>}
                  </FieldSet>
                )}
              </>
            )}

            <FieldSet data-invalid={Boolean(errors.permissions)}>
              <FieldLegend>{t("access.roles.fields.permissions")}</FieldLegend>
              {errors.permissions && <FieldError>{errors.permissions}</FieldError>}
              <div className="grid gap-6 sm:grid-cols-2">
                {groupByArea(catalog).map(([area, entries]) => (
                  <FieldSet key={area} data-testid={`permissions-${area}`}>
                    <FieldLegend variant="label">{t(`access.areas.${area}`)}</FieldLegend>
                    <FieldGroup className="gap-3">
                      {entries.map((entry) => {
                        const inScope = entry.scopes.includes(form.data.scope);
                        const id = `permission-${entry.name}`;
                        return (
                          <Field key={entry.name} orientation="horizontal" data-disabled={!inScope || readOnly}>
                            <Checkbox
                              id={id}
                              checked={form.data.permissions.includes(entry.name)}
                              disabled={!inScope || readOnly}
                              onCheckedChange={(checked) => toggle(entry.name, checked === true)}
                            />
                            <FieldContent>
                              <FieldLabel htmlFor={id}>{t(`access.permissions.${entry.name}.label`)}</FieldLabel>
                              <FieldDescription>
                                {inScope
                                  ? t(`access.permissions.${entry.name}.description`)
                                  : t("access.roles.notInScope")}
                              </FieldDescription>
                            </FieldContent>
                          </Field>
                        );
                      })}
                    </FieldGroup>
                  </FieldSet>
                ))}
              </div>
            </FieldSet>

            {errors.base && <FieldError>{errors.base}</FieldError>}
            {errors.id && <FieldError>{errors.id}</FieldError>}
          </FieldGroup>

          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                {readOnly ? t("common.close") : t("common.cancel")}
              </Button>
            </DialogClose>
            {!readOnly && (
              <Button type="submit" disabled={form.processing}>
                {form.processing && <Loader2 className="animate-spin" />}
                {role ? t("common.save") : t("common.create")}
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
