import { useForm } from "@inertiajs/react";
import { Loader2 } from "lucide-react";
import { useState, type ReactNode } from "react";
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
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { Merchant } from "@/types/merchants";

/**
 * Criação (sem `merchant`) ou edição de cliente num Dialog. O documento só é
 * informado na criação.
 */
export function MerchantFormDialog({ merchant, trigger }: { merchant?: Merchant; trigger: ReactNode }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const editing = Boolean(merchant);
  const form = useForm({ name: merchant?.name ?? "", document: "", email: merchant?.email ?? "" });

  const onOpenChange = (value: boolean) => {
    setOpen(value);
    if (!value) {
      form.reset();
      form.clearErrors();
    }
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const options = {
      preserveScroll: true,
      preserveState: true,
      onSuccess: () => {
        toast.success(t(editing ? "merchants.toast.updated" : "merchants.toast.created"));
        onOpenChange(false);
      },
    };

    if (merchant) form.patch(`/merchants/${merchant.id}`, { ...options, only: ["merchant"] });
    else form.post("/merchants", options);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-6">
          <DialogHeader>
            <DialogTitle>{t(editing ? "merchants.form.editTitle" : "merchants.form.createTitle")}</DialogTitle>
            <DialogDescription>
              {t(editing ? "merchants.form.editDescription" : "merchants.form.createDescription")}
            </DialogDescription>
          </DialogHeader>
          <FieldGroup>
            <Field data-invalid={Boolean(form.errors.name)}>
              <FieldLabel htmlFor="merchant-name">{t("merchants.fields.name")}</FieldLabel>
              <Input
                id="merchant-name"
                required
                value={form.data.name}
                onChange={(event) => form.setData("name", event.target.value)}
                aria-invalid={Boolean(form.errors.name)}
              />
              {form.errors.name && <FieldError>{form.errors.name}</FieldError>}
            </Field>
            {!editing && (
              <Field data-invalid={Boolean(form.errors.document)}>
                <FieldLabel htmlFor="merchant-document">{t("merchants.fields.document")}</FieldLabel>
                <Input
                  id="merchant-document"
                  required
                  inputMode="numeric"
                  value={form.data.document}
                  onChange={(event) => form.setData("document", event.target.value)}
                  aria-invalid={Boolean(form.errors.document)}
                />
                <FieldDescription>{t("merchants.form.documentHint")}</FieldDescription>
                {form.errors.document && <FieldError>{form.errors.document}</FieldError>}
              </Field>
            )}
            <Field data-invalid={Boolean(form.errors.email)}>
              <FieldLabel htmlFor="merchant-email">{t("merchants.fields.email")}</FieldLabel>
              <Input
                id="merchant-email"
                type="email"
                required
                value={form.data.email}
                onChange={(event) => form.setData("email", event.target.value)}
                aria-invalid={Boolean(form.errors.email)}
              />
              {form.errors.email && <FieldError>{form.errors.email}</FieldError>}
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
              {t(editing ? "common.save" : "common.create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
