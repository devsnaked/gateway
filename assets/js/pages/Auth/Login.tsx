import { Head, useForm } from "@inertiajs/react";
import { Loader2, Wallet } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

export default function Login() {
  const { t } = useTranslation();
  const form = useForm({ email: "", password: "" });

  return (
    <Card>
      <Head title={t("auth.title")} />
      <CardHeader className="items-center text-center">
        <Wallet className="mx-auto mb-2 size-8" />
        <CardTitle className="text-xl">{t("auth.title")}</CardTitle>
        <CardDescription>{t("auth.subtitle")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            form.post("/login", { onFinish: () => form.reset("password") });
          }}
        >
          <FieldGroup>
            <Field data-invalid={Boolean(form.errors.email)}>
              <FieldLabel htmlFor="email">{t("auth.email")}</FieldLabel>
              <Input
                id="email"
                type="email"
                autoComplete="username"
                autoFocus
                required
                value={form.data.email}
                onChange={(event) => form.setData("email", event.target.value)}
                aria-invalid={Boolean(form.errors.email)}
              />
              {form.errors.email && <FieldError>{form.errors.email}</FieldError>}
            </Field>
            <Field>
              <FieldLabel htmlFor="password">{t("auth.password")}</FieldLabel>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                required
                value={form.data.password}
                onChange={(event) => form.setData("password", event.target.value)}
              />
            </Field>
            <Button type="submit" className="w-full" disabled={form.processing}>
              {form.processing && <Loader2 className="animate-spin" />}
              {form.processing ? t("auth.submitting") : t("auth.submit")}
            </Button>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}
