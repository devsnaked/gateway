import { Head, Link, router, useForm } from "@inertiajs/react";
import { ArrowLeft, Loader2, MailCheck, Send } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import AuthLayout from "@/layouts/auth-layout";

interface Props {
  sent: boolean;
}

export default function ForgotPassword({ sent }: Props) {
  const { t } = useTranslation();
  const form = useForm({ email: "" });

  return (
    <div className="space-y-6">
      <Head title={t("passwordReset.forgot.title")} />
      <div className="space-y-1">
        <h1 className="text-lg font-semibold tracking-tight">{t("passwordReset.forgot.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("passwordReset.forgot.description")}</p>
      </div>
      {sent ? (
        <div className="space-y-4">
          <Alert>
            <MailCheck />
            <AlertTitle>{t("passwordReset.forgot.sentTitle")}</AlertTitle>
            <AlertDescription>{t("passwordReset.forgot.sentDescription")}</AlertDescription>
          </Alert>
          <Button
            variant="outline"
            className="w-full"
            onClick={() => router.get("/forgot-password")}
          >
            {t("passwordReset.forgot.sendAgain")}
          </Button>
        </div>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            form.post("/forgot-password");
          }}
        >
          <FieldGroup>
            <Field data-invalid={Boolean(form.errors.email)}>
              <FieldLabel htmlFor="email">{t("passwordReset.forgot.email")}</FieldLabel>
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
            <Button type="submit" className="w-full" disabled={form.processing}>
              {form.processing ? <Loader2 className="animate-spin" /> : <Send />}
              {form.processing
                ? t("passwordReset.forgot.submitting")
                : t("passwordReset.forgot.submit")}
            </Button>
          </FieldGroup>
        </form>
      )}
      <Button variant="link" className="w-full" asChild>
        <Link href="/login">
          <ArrowLeft />
          {t("passwordReset.backToLogin")}
        </Link>
      </Button>
    </div>
  );
}

ForgotPassword.layout = AuthLayout;
