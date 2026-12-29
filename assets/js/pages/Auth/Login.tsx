import { Head, Link, useForm } from "@inertiajs/react";
import { Loader2, LogIn } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import AuthLayout from "@/layouts/auth-layout";

export default function Login() {
  const { t } = useTranslation();
  const form = useForm({ email: "", password: "" });

  return (
    <div className="space-y-6">
      <Head title={t("auth.title")} />
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t("auth.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("auth.subtitle")}</p>
      </div>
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
              placeholder="voce@empresa.com"
              value={form.data.email}
              onChange={(event) => form.setData("email", event.target.value)}
              aria-invalid={Boolean(form.errors.email)}
            />
            {form.errors.email && <FieldError>{form.errors.email}</FieldError>}
          </Field>
          <Field>
            <div className="flex items-center justify-between">
              <FieldLabel htmlFor="password">{t("auth.password")}</FieldLabel>
              <Link href="/forgot-password" className="text-sm text-primary hover:underline">
                {t("passwordReset.forgot.title")}
              </Link>
            </div>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              placeholder="••••••••"
              value={form.data.password}
              onChange={(event) => form.setData("password", event.target.value)}
            />
          </Field>
          <Button type="submit" className="w-full" disabled={form.processing}>
            {form.processing ? <Loader2 className="animate-spin" /> : <LogIn />}
            {form.processing ? t("auth.submitting") : t("auth.submit")}
          </Button>
        </FieldGroup>
      </form>
    </div>
  );
}

Login.layout = AuthLayout;
