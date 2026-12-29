import { useForm } from "@inertiajs/react";
import { Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="grid gap-6">
          <DialogHeader>
            <DialogTitle>{t("access.users.resetPassword")}</DialogTitle>
            <DialogDescription>{t("access.users.resetPasswordDescription", { name: user.name })}</DialogDescription>
          </DialogHeader>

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

          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                {t("common.cancel")}
              </Button>
            </DialogClose>
            <Button type="submit" disabled={form.processing}>
              {form.processing && <Loader2 className="animate-spin" />}
              {t("common.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
