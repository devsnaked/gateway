import { useForm } from "@inertiajs/react";
import { Loader2 } from "lucide-react";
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
import { Dialog, DialogClose } from "@/components/ui/dialog";
import { Field, FieldContent, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { WebhookEndpoint } from "@/types/integration";
import type { Ref } from "@/types/payments";

/**
 * Criação (sem `endpoint`) ou edição de um endpoint. Use `key` no pai para
 * recriar o formulário ao trocar de endpoint. O secret da criação volta na
 * prop `revealedSecret`.
 */
export function WebhookFormDialog({
  open,
  onOpenChange,
  endpoint,
  eventsCatalog,
  merchants,
  platform,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  endpoint?: WebhookEndpoint;
  eventsCatalog: string[];
  merchants?: Ref[];
  platform: boolean;
}) {
  const { t } = useTranslation();
  const form = useForm({
    url: endpoint?.url ?? "",
    events: endpoint?.events ?? ([] as string[]),
    description: endpoint?.description ?? "",
    active: endpoint?.active ?? true,
    merchant_id: "",
  });
  const errors = form.errors as Record<string, string | undefined>;

  // O backend ignora `merchant_id` na edição e para usuários de cliente.
  const submit = () => {
    if (endpoint) {
      form.patch(`/webhooks/${endpoint.id}`, {
        onSuccess: () => {
          onOpenChange(false);
          toast.success(t("integration.webhooks.updated"));
        },
      });
    } else {
      form.post("/webhooks", {
        onSuccess: () => {
          onOpenChange(false);
          form.reset();
          toast.success(t("integration.webhooks.created"));
        },
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <FormDialogContent size="md">
        <FormDialogForm
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <FormDialogHeader
            title={t(endpoint ? "integration.webhooks.form.editTitle" : "integration.webhooks.form.createTitle")}
            description={t("integration.webhooks.form.description")}
          />
          <FormDialogBody>
            <FieldGroup>
              <Field data-invalid={Boolean(errors.url)}>
                <FieldLabel htmlFor="webhook-url">{t("integration.webhooks.fields.url")}</FieldLabel>
                <Input
                  id="webhook-url"
                  type="url"
                  required
                  autoFocus
                  placeholder={t("integration.webhooks.form.urlPlaceholder")}
                  value={form.data.url}
                  onChange={(event) => form.setData("url", event.target.value)}
                  aria-invalid={Boolean(errors.url)}
                />
                {errors.url && <FieldError>{errors.url}</FieldError>}
              </Field>
              {platform && !endpoint && (
                <MerchantSelect
                  id="webhook-merchant"
                  merchants={merchants}
                  value={form.data.merchant_id}
                  onChange={(value) => form.setData("merchant_id", value)}
                  error={errors.merchant_id}
                />
              )}
              <CheckboxList
                id="webhook-event"
                legend={t("integration.webhooks.fields.events")}
                options={eventsCatalog}
                label={(event) => t(`integration.events.${event}`, { defaultValue: event })}
                value={form.data.events}
                onChange={(value) => form.setData("events", value)}
                error={errors.events}
              />
              <Field data-invalid={Boolean(errors.description)}>
                <FieldLabel htmlFor="webhook-description">{t("integration.webhooks.fields.description")}</FieldLabel>
                <Textarea
                  id="webhook-description"
                  rows={2}
                  placeholder={t("integration.webhooks.form.descriptionPlaceholder")}
                  value={form.data.description}
                  onChange={(event) => form.setData("description", event.target.value)}
                  aria-invalid={Boolean(errors.description)}
                />
                {errors.description && <FieldError>{errors.description}</FieldError>}
              </Field>
              <Field orientation="horizontal">
                <FieldContent>
                  <FieldLabel htmlFor="webhook-active">{t("integration.webhooks.fields.active")}</FieldLabel>
                  <FieldDescription>{t("integration.webhooks.form.activeHint")}</FieldDescription>
                </FieldContent>
                <Switch
                  id="webhook-active"
                  checked={form.data.active}
                  onCheckedChange={(checked) => form.setData("active", checked)}
                />
              </Field>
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
              {t(endpoint ? "common.save" : "common.create")}
            </Button>
          </FormDialogFooter>
        </FormDialogForm>
      </FormDialogContent>
    </Dialog>
  );
}
