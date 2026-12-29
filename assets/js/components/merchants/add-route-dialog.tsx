import { useForm } from "@inertiajs/react";
import { Loader2, Plus } from "lucide-react";
import { useState } from "react";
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
import { Dialog, DialogClose, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { MerchantRoute, ProviderOption, RouteMethod } from "@/types/merchants";

/**
 * Nova rota para um método: só provedores ativos que suportam o método e
 * ainda não estão nas rotas dele; prioridade sugerida logo após a última.
 */
export function AddRouteDialog({
  merchantId,
  method,
  routes,
  providers,
}: {
  merchantId: string;
  method: RouteMethod;
  routes: MerchantRoute[];
  providers: ProviderOption[];
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const used = new Set(routes.map((route) => route.provider.id));
  const options = providers.filter((provider) => provider.methods.includes(method) && !used.has(provider.id));
  const nextPriority = Math.min(100, Math.max(0, ...routes.map((route) => route.priority)) + 1);
  const form = useForm({ provider_id: "", method, priority: String(nextPriority) });
  // Chaves de erro chegam camelizadas e podem vir em campos fora do formulário
  // (ex.: rota repetida); mostra todas juntas.
  const errors = Object.values(form.errors as Record<string, string>);

  const onOpenChange = (value: boolean) => {
    setOpen(value);
    if (value) form.setData({ provider_id: "", method, priority: String(nextPriority) });
    else form.clearErrors();
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    form.post(`/merchants/${merchantId}/routes`, {
      only: ["routes"],
      preserveScroll: true,
      preserveState: true,
      onSuccess: () => {
        toast.success(t("merchants.routes.toast.added"));
        onOpenChange(false);
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button size="sm" data-testid={`add-route-${method}`}>
          <Plus />
          {t("merchants.routes.add")}
        </Button>
      </DialogTrigger>
      <FormDialogContent size="sm">
        <FormDialogForm onSubmit={submit}>
          <FormDialogHeader
            title={t("merchants.routes.addTitle", { method: t(`merchants.routes.methods.${method}`) })}
            description={t("merchants.routes.addDescription")}
          />
          <FormDialogBody>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="route-provider">{t("merchants.routes.provider")}</FieldLabel>
                <Select
                  value={form.data.provider_id}
                  onValueChange={(value) => form.setData("provider_id", value)}
                  disabled={options.length === 0}
                >
                  <SelectTrigger id="route-provider" className="w-full">
                    <SelectValue placeholder={t("merchants.routes.selectProvider")} />
                  </SelectTrigger>
                  <SelectContent>
                    {options.map((provider) => (
                      <SelectItem key={provider.id} value={provider.id}>
                        {provider.name} ({t(`merchants.environments.${provider.environment}`)})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {options.length === 0 && <FieldDescription>{t("merchants.routes.noProviders")}</FieldDescription>}
              </Field>
              <Field>
                <FieldLabel htmlFor="route-priority">{t("merchants.routes.priority")}</FieldLabel>
                <Input
                  id="route-priority"
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={form.data.priority}
                  onChange={(event) => form.setData("priority", event.target.value)}
                />
                <FieldDescription>{t("merchants.routes.priorityHint")}</FieldDescription>
              </Field>
              {errors.length > 0 && <FieldError errors={errors.map((message) => ({ message }))} />}
            </FieldGroup>
          </FormDialogBody>
          <FormDialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                {t("common.cancel")}
              </Button>
            </DialogClose>
            <Button type="submit" disabled={form.processing || !form.data.provider_id}>
              {form.processing && <Loader2 className="animate-spin" />}
              {t("common.create")}
            </Button>
          </FormDialogFooter>
        </FormDialogForm>
      </FormDialogContent>
    </Dialog>
  );
}
