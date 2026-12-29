import { Head, Link, useForm } from "@inertiajs/react";
import { ArrowLeft, CircleAlert, KeyRound, Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import AuthLayout from "@/layouts/auth-layout";

interface Props {
  token: string;
}

export default function ResetPassword({ token }: Props) {
  const { t } = useTranslation();
  const form = useForm({ token, password: "", password_confirmation: "" });
  // Erros chegam em camelCase; `token` = link inválido/expirado.
  const errors = form.errors as Record<string, string | undefined>;
  const confirmationError = errors.passwordConfirmation;

  return (
    <div className="space-y-6">
      <Head title={t("passwordReset.reset.title")} />
      <div className="space-y-1">
        <h1 className="text-lg font-semibold tracking-tight">{t("passwordReset.reset.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("passwordReset.reset.description")}</p>
      </div>
      {(errors.token || errors.base) && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertDescription>
            <p>{errors.token ?? errors.base}</p>
            {errors.token && (
              <Link href="/forgot-password" className="font-medium underline underline-offset-4">
                {t("passwordReset.reset.requestNew")}
              </Link>
            )}
          </AlertDescription>
        </Alert>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          form.post("/reset-password", {
            onFinish: () => form.reset("password", "password_confirmation"),
          });
        }}
      >
        <FieldGroup>
          <Field data-invalid={Boolean(errors.password)}>
            <FieldLabel htmlFor="password">{t("passwordReset.reset.password")}</FieldLabel>
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              autoFocus
              required
              minLength={8}
              value={form.data.password}
              onChange={(event) => form.setData("password", event.target.value)}
              aria-invalid={Boolean(errors.password)}
            />
            {errors.password && <FieldError>{errors.password}</FieldError>}
          </Field>
          <Field data-invalid={Boolean(confirmationError)}>
            <FieldLabel htmlFor="password_confirmation">
              {t("passwordReset.reset.passwordConfirmation")}
            </FieldLabel>
            <Input
              id="password_confirmation"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={form.data.password_confirmation}
              onChange={(event) => form.setData("password_confirmation", event.target.value)}
              aria-invalid={Boolean(confirmationError)}
            />
            {confirmationError && <FieldError>{confirmationError}</FieldError>}
          </Field>
          <Button type="submit" className="w-full" disabled={form.processing}>
            {form.processing ? <Loader2 className="animate-spin" /> : <KeyRound />}
            {form.processing ? t("passwordReset.reset.submitting") : t("passwordReset.reset.submit")}
          </Button>
        </FieldGroup>
      </form>
      <Button variant="link" className="w-full" asChild>
        <Link href="/login">
          <ArrowLeft />
          {t("passwordReset.backToLogin")}
        </Link>
      </Button>
    </div>
  );
}

ResetPassword.layout = AuthLayout;
