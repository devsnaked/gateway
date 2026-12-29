import { Head, Link } from "@inertiajs/react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";

export default function Error({ status }: { status: 403 | 404 | 500 }) {
  const { t } = useTranslation();
  const known = [403, 404, 500].includes(status) ? status : 500;

  return (
    <Card className="mx-auto w-full max-w-md">
      <Head title={t(`error.${known}.title`)} />
      <CardHeader>
        <CardDescription>{status}</CardDescription>
        <CardTitle className="text-xl">{t(`error.${known}.title`)}</CardTitle>
        <CardDescription>{t(`error.${known}.description`)}</CardDescription>
      </CardHeader>
      <CardFooter>
        <Button asChild>
          <Link href="/dashboard">{t("error.back")}</Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
