import { useForm, usePage } from "@inertiajs/react";
import { Loader2 } from "lucide-react";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { useRoleName } from "@/components/access/role-label";
import { Button } from "@/components/ui/button";
import {
  FormDialogBody,
  FormDialogContent,
  FormDialogFooter,
  FormDialogForm,
  FormDialogHeader,
} from "@/components/form-dialog";
import { Dialog, DialogClose } from "@/components/ui/dialog";
import { Field, FieldContent, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import type { AccessUser, RoleRef } from "@/types/access";
import type { Ref } from "@/types/payments";

const initialData = (user?: AccessUser) => ({
  name: user?.name ?? "",
  email: user?.email ?? "",
  password: "",
  roleId: user?.role.id ?? "",
  merchantId: "",
  active: user?.active ?? true,
});

/**
 * Criação (sem `user`) ou edição de usuário num Dialog controlado.
 *
 * O papel vem da lista de papéis que o ator pode atribuir; na edição só os do
 * mesmo escopo (o cliente do usuário não muda). A plataforma escolhe o cliente
 * quando o papel é de cliente; um usuário de cliente cria sempre no próprio
 * cliente. O próprio usuário não troca o papel nem se desativa.
 */
export function UserFormDialog({
  open,
  onOpenChange,
  user,
  roles,
  merchants,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user?: AccessUser;
  roles?: RoleRef[];
  merchants?: Ref[];
}) {
  const { t } = useTranslation();
  const roleName = useRoleName();
  const { auth } = usePage().props;
  const self = user !== undefined && auth.user?.id === user.id;
  const form = useForm(initialData(user));
  const baseError = (form.errors as Record<string, string | undefined>).base;

  useEffect(() => {
    if (open) {
      form.setData(initialData(user));
      form.clearErrors();
    }
    // Recarrega o formulário a cada abertura, com os dados mais recentes do usuário.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const options = (() => {
    if (!roles || !user) return roles;
    const sameScope = roles.filter((role) => role.scope === user.role.scope);
    return sameScope.some((role) => role.id === user.role.id) ? sameScope : [user.role, ...sameScope];
  })();

  const selectedRole = options?.find((role) => role.id === form.data.roleId);
  const chooseMerchant = !user && auth.scope === "platform" && selectedRole?.scope === "merchant";

  const submit = (event: React.FormEvent) => {
    event.preventDefault();

    if (user) {
      form.transform((data) => ({
        name: data.name,
        email: data.email,
        ...(data.roleId !== user.role.id && { role_id: data.roleId }),
        ...(!self && { active: data.active }),
      }));
      form.patch(`/users/${user.id}`, {
        preserveScroll: true,
        only: ["users", "filters"],
        onSuccess: () => {
          toast.success(t("access.users.updated"));
          onOpenChange(false);
        },
      });
    } else {
      form.transform((data) => ({
        name: data.name,
        email: data.email,
        password: data.password,
        role_id: data.roleId,
        active: data.active,
        merchant_id: chooseMerchant ? data.merchantId : "",
      }));
      form.post("/users", {
        // Recarga parcial: a lista não volta ao Skeleton e o Dialog mantém os erros.
        preserveScroll: true,
        only: ["users", "filters"],
        onSuccess: () => {
          toast.success(t("access.users.created"));
          onOpenChange(false);
        },
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <FormDialogContent size="md">
        <FormDialogForm onSubmit={submit}>
          <FormDialogHeader
            title={user ? t("access.users.edit") : t("access.users.new")}
            description={user ? t("access.users.editDescription") : t("access.users.newDescription")}
          />
          <FormDialogBody>
            <FieldGroup>
              <Field data-invalid={Boolean(form.errors.name)}>
                <FieldLabel htmlFor="user-name">{t("access.users.fields.name")}</FieldLabel>
                <Input
                  id="user-name"
                  required
                  value={form.data.name}
                  onChange={(event) => form.setData("name", event.target.value)}
                  aria-invalid={Boolean(form.errors.name)}
                />
                {form.errors.name && <FieldError>{form.errors.name}</FieldError>}
              </Field>

              <Field data-invalid={Boolean(form.errors.email)}>
                <FieldLabel htmlFor="user-email">{t("access.users.fields.email")}</FieldLabel>
                <Input
                  id="user-email"
                  type="email"
                  required
                  autoComplete="off"
                  value={form.data.email}
                  onChange={(event) => form.setData("email", event.target.value)}
                  aria-invalid={Boolean(form.errors.email)}
                />
                {form.errors.email && <FieldError>{form.errors.email}</FieldError>}
              </Field>

              {!user && (
                <Field data-invalid={Boolean(form.errors.password)}>
                  <FieldLabel htmlFor="user-password">{t("access.users.fields.password")}</FieldLabel>
                  <Input
                    id="user-password"
                    type="password"
                    required
                    autoComplete="new-password"
                    value={form.data.password}
                    onChange={(event) => form.setData("password", event.target.value)}
                    aria-invalid={Boolean(form.errors.password)}
                  />
                  <FieldDescription>{t("access.users.fields.passwordHint")}</FieldDescription>
                  {form.errors.password && <FieldError>{form.errors.password}</FieldError>}
                </Field>
              )}

              {!self && (
                <Field data-invalid={Boolean(form.errors.roleId)}>
                  <FieldLabel htmlFor="user-role">{t("access.users.fields.role")}</FieldLabel>
                  {options ? (
                    <Select value={form.data.roleId} onValueChange={(value) => form.setData("roleId", value)}>
                      <SelectTrigger id="user-role" className="w-full" aria-invalid={Boolean(form.errors.roleId)}>
                        <SelectValue placeholder={t("access.users.fields.rolePlaceholder")} />
                      </SelectTrigger>
                      <SelectContent>
                        {options.map((role) => (
                          <SelectItem key={role.id} value={role.id}>
                            {roleName(role)} · {t(`scope.${role.scope}`)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Skeleton className="h-9 w-full" />
                  )}
                  <FieldDescription>{t("access.users.fields.roleHint")}</FieldDescription>
                  {form.errors.roleId && <FieldError>{form.errors.roleId}</FieldError>}
                </Field>
              )}

              {chooseMerchant && (
                <Field data-invalid={Boolean(form.errors.merchantId)}>
                  <FieldLabel htmlFor="user-merchant">{t("access.users.fields.merchant")}</FieldLabel>
                  {merchants ? (
                    <Select value={form.data.merchantId} onValueChange={(value) => form.setData("merchantId", value)}>
                      <SelectTrigger
                        id="user-merchant"
                        className="w-full"
                        aria-invalid={Boolean(form.errors.merchantId)}
                      >
                        <SelectValue placeholder={t("access.users.fields.merchantPlaceholder")} />
                      </SelectTrigger>
                      <SelectContent>
                        {merchants.map((merchant) => (
                          <SelectItem key={merchant.id} value={merchant.id}>
                            {merchant.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Skeleton className="h-9 w-full" />
                  )}
                  <FieldDescription>{t("access.users.fields.merchantHint")}</FieldDescription>
                  {form.errors.merchantId && <FieldError>{form.errors.merchantId}</FieldError>}
                </Field>
              )}

              {!self && (
                <Field orientation="horizontal" data-invalid={Boolean(form.errors.active)}>
                  <FieldContent>
                    <FieldLabel htmlFor="user-active">{t("access.users.fields.active")}</FieldLabel>
                    <FieldDescription>{t("access.users.fields.activeHint")}</FieldDescription>
                    {form.errors.active && <FieldError>{form.errors.active}</FieldError>}
                  </FieldContent>
                  <Switch
                    id="user-active"
                    checked={form.data.active}
                    onCheckedChange={(checked) => form.setData("active", checked)}
                  />
                </Field>
              )}

              {baseError && <FieldError>{baseError}</FieldError>}
            </FieldGroup>
          </FormDialogBody>
          <FormDialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                {t("common.cancel")}
              </Button>
            </DialogClose>
            <Button type="submit" disabled={form.processing}>
              {form.processing && <Loader2 className="animate-spin" />}
              {user ? t("common.save") : t("common.create")}
            </Button>
          </FormDialogFooter>
        </FormDialogForm>
      </FormDialogContent>
    </Dialog>
  );
}
