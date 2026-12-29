import { useForm } from "@inertiajs/react";
import type { FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import {
  FormDialogBody,
  FormDialogContent,
  FormDialogFooter,
  FormDialogForm,
  FormDialogHeader,
  FormSection,
} from "@/components/form-dialog";
import { Dialog } from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel, FieldSet, FieldLegend } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { Credential, CredentialField, Environment, ProviderDetail, ProviderKind } from "@/types/providers";

const ENVIRONMENTS: Environment[] = ["sandbox", "production"];

interface FormData {
  name: string;
  kind: string;
  environment: Environment;
  active: boolean;
  credentials: Record<string, string>;
}

/**
 * Criação (com `kinds`) ou edição (com `provider`) de provedor. Os campos de
 * credencial vêm do adapter do tipo; secretos já salvos ficam em branco e só
 * são trocados se o usuário digitar um valor novo.
 */
export function ProviderFormDialog({
  open,
  onOpenChange,
  kinds,
  provider,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kinds?: ProviderKind[];
  provider?: ProviderDetail;
}) {
  const { t } = useTranslation();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <FormDialogContent>
        <FormDialogHeader
          title={t(provider ? "providers.form.editTitle" : "providers.form.createTitle")}
          description={t("providers.form.description")}
        />
        {/* Dentro do DialogContent: o formulário recomeça a cada abertura. */}
        <ProviderForm kinds={kinds} provider={provider} onDone={() => onOpenChange(false)} />
      </FormDialogContent>
    </Dialog>
  );
}

function ProviderForm({
  kinds,
  provider,
  onDone,
}: {
  kinds?: ProviderKind[];
  provider?: ProviderDetail;
  onDone: () => void;
}) {
  const { t } = useTranslation();

  const form = useForm<FormData>({
    name: provider?.name ?? "",
    kind: provider?.kind ?? kinds?.[0]?.kind ?? "",
    environment: provider?.environment ?? "sandbox",
    active: provider?.active ?? true,
    credentials: Object.fromEntries(
      (provider?.credentials ?? []).map((field) => [field.key, field.secret ? "" : (field.value ?? "")]),
    ),
  });

  const errors = form.errors as Record<string, string | undefined>;
  const fields: (CredentialField | Credential)[] = provider
    ? provider.credentials
    : (kinds?.find((kind) => kind.kind === form.data.kind)?.fields ?? []);

  const submit = (event: FormEvent) => {
    event.preventDefault();

    const options = {
      preserveScroll: true,
      onSuccess: () => {
        toast.success(t(provider ? "common.saved" : "providers.form.created"));
        onDone();
      },
    };

    if (provider) form.patch(`/providers/${provider.id}`, options);
    else form.post("/providers", options);
  };

  return (
    <FormDialogForm onSubmit={submit}>
      <FormDialogBody>
        <FormSection title={t("providers.form.accountSection")}>
          <FieldGroup>
            <Field data-invalid={!!errors.name}>
              <FieldLabel htmlFor="provider-name">{t("providers.fields.name")}</FieldLabel>
              <Input
                id="provider-name"
                value={form.data.name}
                onChange={(event) => form.setData("name", event.target.value)}
                aria-invalid={!!errors.name}
              />
              <FieldError>{errors.name}</FieldError>
            </Field>

            {!provider && (
              <>
                <Field data-invalid={!!errors.kind}>
                  <FieldLabel htmlFor="provider-kind">{t("providers.fields.kind")}</FieldLabel>
                  <Select
                    value={form.data.kind}
                    onValueChange={(kind) => form.setData((data) => ({ ...data, kind, credentials: {} }))}
                  >
                    <SelectTrigger id="provider-kind" className="w-full" aria-invalid={!!errors.kind}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {kinds?.map((kind) => (
                        <SelectItem key={kind.kind} value={kind.kind}>
                          {t(`providers.kinds.${kind.kind}`, { defaultValue: kind.kind })}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError>{errors.kind}</FieldError>
                </Field>

                <FieldSet data-invalid={!!errors.environment}>
                  <FieldLegend variant="label">{t("providers.fields.environment")}</FieldLegend>
                  <RadioGroup
                    value={form.data.environment}
                    onValueChange={(environment) => form.setData("environment", environment as Environment)}
                    className="grid grid-cols-2 gap-2"
                  >
                    {ENVIRONMENTS.map((environment) => (
                      <FieldLabel key={environment} htmlFor={`provider-environment-${environment}`}>
                        <Field orientation="horizontal">
                          <RadioGroupItem id={`provider-environment-${environment}`} value={environment} />
                          <span>{t(`providers.environments.${environment}`)}</span>
                        </Field>
                      </FieldLabel>
                    ))}
                  </RadioGroup>
                  <FieldError>{errors.environment}</FieldError>
                </FieldSet>
              </>
            )}

            <Field orientation="horizontal">
              <Switch
                id="provider-active"
                checked={form.data.active}
                onCheckedChange={(active) => form.setData("active", active)}
              />
              <FieldLabel htmlFor="provider-active" className="font-normal">
                {t("providers.fields.active")}
              </FieldLabel>
            </Field>
          </FieldGroup>
        </FormSection>

        <FormSection
          title={t("providers.credentials.title")}
          description={t(provider ? "providers.form.credentialsEditHint" : "providers.form.credentialsHint")}
        >
          <FieldGroup className="gap-4">
            {fields.map((field) => {
              const saved = "set" in field && field.set;
              const id = `provider-credential-${field.key}`;
              const error = errors[`credentials.${field.key}`];

              return (
                <Field key={field.key} data-invalid={!!error}>
                  <FieldLabel htmlFor={id}>
                    {t(`providers.credentialFields.${field.key}`, { defaultValue: field.key })}
                    {field.required && <span className="text-muted-foreground">*</span>}
                  </FieldLabel>
                  <Input
                    id={id}
                    type={field.secret ? "password" : "text"}
                    autoComplete={field.secret ? "new-password" : "off"}
                    value={form.data.credentials[field.key] ?? ""}
                    placeholder={field.secret && saved ? t("providers.form.secretSaved") : undefined}
                    onChange={(event) =>
                      form.setData("credentials", { ...form.data.credentials, [field.key]: event.target.value })
                    }
                    aria-invalid={!!error}
                  />
                  <FieldError>{error}</FieldError>
                </Field>
              );
            })}
          </FieldGroup>
          <FieldError>{errors.credentials}</FieldError>
        </FormSection>

        <FieldError>{errors.base}</FieldError>
      </FormDialogBody>
      <FormDialogFooter submitLabel={t(provider ? "common.save" : "common.create")} processing={form.processing} />
    </FormDialogForm>
  );
}
