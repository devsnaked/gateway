import { Head, usePage } from "@inertiajs/react";
import { useTranslation } from "react-i18next";

import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function DashboardIndex() {
  const { t } = useTranslation();
  const { auth } = usePage().props;
  const user = auth.user!;

  return (
    <>
      <Head title={t("dashboard.title")} />
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl" data-testid="welcome">
            {t("dashboard.welcome", { name: user.name })}
          </CardTitle>
          <CardDescription>
            {t("dashboard.role", { role: user.role.name, scope: auth.scope ? t(`scope.${auth.scope}`) : "" })}
          </CardDescription>
        </CardHeader>
      </Card>
    </>
  );
}
