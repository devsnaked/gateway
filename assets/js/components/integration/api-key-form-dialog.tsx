import { useForm } from "@inertiajs/react";
import { Loader2, Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { CheckboxList } from "@/components/integration/checkbox-list";
import { MerchantSelect } from "@/components/integration/merchant-select";
import { Button } from "@/components/ui/button";
import {
  FormDialogBody,
  FormDialogContent,
  FormDialogFooter,
  FormDialogForm,
  FormDialogHeader,
} from "@/components/form-dialog";
import { Dialog, DialogClose, DialogTrigger } from "@/components/ui/dialog";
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
import type { Ref } from "@/types/payments";

const MODES = ["test", "live"] as const;

/** Botão "Nova chave" + Dialog de criação. O segredo volta na prop `revealedSecret`. */
export function ApiKeyFormDialog({
  permissionsCatalog,
  merchants,
  platform,
}: {
  permissionsCatalog: string[];
  merchants?: Ref[];
  platform: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const form = useForm({
    name: "",
    mode: "test" as (typeof MODES)[number],
    permissions: [] as string[],
    merchant_id: "",
  });
  const errors = form.errors as Record<string, string | undefined>;

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        if (!value) {
          form.reset();
          form.clearErrors();
        }
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <Plus />
          {t("integration.apiKeys.new")}
        </Button>
      </DialogTrigger>
      <FormDialogContent size="md">
        <FormDialogForm
          onSubmit={(event) => {
            event.preventDefault();
            form.post("/api-keys", {
              onSuccess: () => {
                setOpen(false);
                form.reset();
                toast.success(t("integration.apiKeys.created"));
              },
            });
          }}
        >
          <FormDialogHeader
            title={t("integration.apiKeys.form.title")}
            description={t("integration.apiKeys.form.description")}
          />
          <FormDialogBody>
            <FieldGroup>
              <Field data-invalid={Boolean(errors.name)}>
                <FieldLabel htmlFor="api-key-name">{t("integration.apiKeys.fields.name")}</FieldLabel>
                <Input
                  id="api-key-name"
                  required
                  autoFocus
                  placeholder={t("integration.apiKeys.form.namePlaceholder")}
                  value={form.data.name}
                  onChange={(event) => form.setData("name", event.target.value)}
                  aria-invalid={Boolean(errors.name)}
                />
                {errors.name && <FieldError>{errors.name}</FieldError>}
              </Field>
              {platform && (
                <MerchantSelect
                  id="api-key-merchant"
                  merchants={merchants}
                  value={form.data.merchant_id}
                  onChange={(value) => form.setData("merchant_id", value)}
                  error={errors.merchant_id}
                />
              )}
              <FieldSet data-invalid={Boolean(errors.mode)}>
                <FieldLegend variant="label">{t("common.mode")}</FieldLegend>
                <RadioGroup
                  value={form.data.mode}
                  onValueChange={(value) => form.setData("mode", value as (typeof MODES)[number])}
                  className="grid gap-3 sm:grid-cols-2"
                >
                  {MODES.map((mode) => (
                    <FieldLabel key={mode} htmlFor={`api-key-mode-${mode}`}>
                      <Field orientation="horizontal">
                        <RadioGroupItem id={`api-key-mode-${mode}`} value={mode} />
                        <FieldContent>
                          <span className="font-medium">{t(`mode.${mode}`)}</span>
                          <FieldDescription>{t(`integration.apiKeys.form.${mode}Hint`)}</FieldDescription>
                        </FieldContent>
                      </Field>
                    </FieldLabel>
                  ))}
                </RadioGroup>
                {errors.mode && <FieldError>{errors.mode}</FieldError>}
              </FieldSet>
              <CheckboxList
                id="api-key-permission"
                legend={t("integration.apiKeys.fields.permissions")}
                options={permissionsCatalog}
                label={(permission) => t(`integration.permissions.${permission}`, { defaultValue: permission })}
                value={form.data.permissions}
                onChange={(value) => form.setData("permissions", value)}
                error={errors.permissions}
              />
              {errors.base && <FieldError>{errors.base}</FieldError>}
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
              {t("common.create")}
            </Button>
          </FormDialogFooter>
        </FormDialogForm>
      </FormDialogContent>
    </Dialog>
  );
}
