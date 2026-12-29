import { useForm } from "@inertiajs/react";
import { Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  FormDialogBody,
  FormDialogContent,
  FormDialogFooter,
  FormDialogForm,
  FormDialogHeader,
} from "@/components/form-dialog";
import { Dialog, DialogClose } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { AccessUser } from "@/types/access";

/** Define uma nova senha para o usuário (administração). */
export function PasswordDialog({
  open,
  onOpenChange,
  user,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: AccessUser;
}) {
  const { t } = useTranslation();
  const form = useForm({ password: "" });

  const changeOpen = (value: boolean) => {
    onOpenChange(value);
    if (!value) form.resetAndClearErrors();
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    form.post(`/users/${user.id}/password`, {
      preserveScroll: true,
      only: ["users", "filters"],
      onSuccess: () => {
        toast.success(t("access.users.passwordReset"));
        changeOpen(false);
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <FormDialogContent size="sm">
        <FormDialogForm onSubmit={submit}>
          <FormDialogHeader
            title={t("access.users.resetPassword")}
            description={t("access.users.resetPasswordDescription", { name: user.name })}
          />
          <FormDialogBody>
            <FieldGroup>
              <Field data-invalid={Boolean(form.errors.password)}>
                <FieldLabel htmlFor={`password-${user.id}`}>{t("access.users.fields.newPassword")}</FieldLabel>
                <Input
                  id={`password-${user.id}`}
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
              {t("common.save")}
            </Button>
          </FormDialogFooter>
        </FormDialogForm>
      </FormDialogContent>
    </Dialog>
  );
}
