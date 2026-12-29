import { Deferred, Link, router } from "@inertiajs/react";
import { ArrowLeft, CircleAlert, CircleCheck, Copy, Pencil, PlugZap } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { DataTable, type Column } from "@/components/data-table";
import { DetailList } from "@/components/detail-list";
import { PageHeader } from "@/components/page-header";
import { ActiveBadge, EnvironmentBadge, LastCheckBadge } from "@/components/providers/provider-badges";
import { ProviderFormDialog } from "@/components/providers/provider-form-dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useCan } from "@/hooks/use-can";
import { formatDateTime, formatMoney } from "@/lib/format";
import type { CheckResult, ProviderDetail, ProviderRoute } from "@/types/providers";

interface Props {
  id: string;
  provider?: ProviderDetail;
  checkResult: CheckResult | null;
}

export default function ProviderShow({ id, provider, checkResult }: Props) {
  const { t } = useTranslation();
  const can = useCan();
  const [editing, setEditing] = useState(false);
  const [checking, setChecking] = useState(false);

  const webhookUrl = `${window.location.origin}/webhooks/providers/${id}`;

  const copy = async (text: string) => {
    await navigator.clipboard.writeText(text);
    toast.success(t("common.copied"));
  };

  const detailItems: [string, React.ReactNode][] | undefined = provider && [
    [t("providers.fields.id"), provider.id],
    [t("providers.fields.name"), provider.name],
    [t("providers.fields.kind"), t(`providers.kinds.${provider.kind}`, { defaultValue: provider.kind })],
    [t("providers.fields.environment"), <EnvironmentBadge environment={provider.environment} />],
    [t("common.status"), <ActiveBadge active={provider.active} />],
    [
      t("providers.fields.methods"),
      <span className="flex flex-wrap gap-1">
        {provider.methods.map((method) => (
          <Badge key={method} variant="outline">
            {t(`providers.methods.${method}`)}
          </Badge>
        ))}
      </span>,
    ],
    [t("providers.fields.lastCheck"), <LastCheckBadge provider={provider} />],
    [t("providers.fields.lastCheckedAt"), formatDateTime(provider.lastCheckedAt)],
    [t("providers.fields.lastCheckError"), provider.lastCheckError],
    [t("common.createdAt"), formatDateTime(provider.insertedAt)],
  ];

  // Secretos nunca chegam com valor: só sabemos se estão definidos.
  const credentialItems: [string, React.ReactNode][] | undefined = provider?.credentials.map((field) => [
    t(`providers.credentialFields.${field.key}`, { defaultValue: field.key }),
    <span data-testid={`credential-${field.key}`}>
      {!field.set ? (
        <span className="text-muted-foreground">{t("providers.credentials.notSet")}</span>
      ) : field.secret ? (
        "••••••"
      ) : (
        <span className="font-mono">{field.value}</span>
      )}
    </span>,
  ]);

  const routeColumns: Column<ProviderRoute>[] = [
    {
      key: "merchant",
      header: t("common.merchant"),
      cell: (row) => (
        <Button variant="link" className="h-auto p-0" asChild>
          <Link href={`/merchants/${row.merchant.id}`}>{row.merchant.name}</Link>
        </Button>
      ),
    },
    { key: "method", header: t("providers.fields.method"), cell: (row) => t(`providers.methods.${row.method}`) },
    { key: "priority", header: t("providers.fields.priority"), cell: (row) => row.priority },
    { key: "active", header: t("common.status"), cell: (row) => <ActiveBadge active={row.active} /> },
  ];

  return (
    <>
      <PageHeader
        title={provider?.name ?? t("providers.show")}
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href="/providers">
                <ArrowLeft />
                {t("common.back")}
              </Link>
            </Button>
            {can("providers.manage") && (
              <>
                <Button
                  variant="outline"
                  disabled={checking}
                  onClick={() =>
                    router.post(
                      `/providers/${id}/check`,
                      {},
                      { preserveScroll: true, onStart: () => setChecking(true), onFinish: () => setChecking(false) },
                    )
                  }
                >
                  <PlugZap />
                  {t(checking ? "providers.check.running" : "providers.check.action")}
                </Button>
                <Button onClick={() => setEditing(true)} disabled={!provider}>
                  <Pencil />
                  {t("common.edit")}
                </Button>
              </>
            )}
          </>
        }
      />

      {checkResult &&
        (checkResult.ok ? (
          <Alert data-testid="check-result">
            <CircleCheck />
            <AlertTitle>{t("providers.check.success")}</AlertTitle>
            <AlertDescription>
              {t("providers.check.balance", {
                available: formatMoney(checkResult.availableCents),
                blocked: formatMoney(checkResult.blockedCents),
              })}
            </AlertDescription>
          </Alert>
        ) : (
          <Alert variant="destructive" data-testid="check-result">
            <CircleAlert />
            <AlertTitle>{t("providers.check.failure")}</AlertTitle>
            <AlertDescription className="break-all">{checkResult.error}</AlertDescription>
          </Alert>
        ))}

      <Card>
        <CardHeader>
          <CardTitle>{t("common.details")}</CardTitle>
        </CardHeader>
        <CardContent>
          <Deferred data="provider" fallback={<DetailList />}>
            <DetailList items={detailItems} />
          </Deferred>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("providers.credentials.title")}</CardTitle>
          <CardDescription>{t("providers.credentials.description")}</CardDescription>
        </CardHeader>
        <CardContent>
          <Deferred data="provider" fallback={<DetailList />}>
            <DetailList items={credentialItems} />
          </Deferred>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("providers.webhook.title")}</CardTitle>
          <CardDescription>{t("providers.webhook.description")}</CardDescription>
        </CardHeader>
        <CardContent className="flex gap-2">
          <Input readOnly value={webhookUrl} className="font-mono text-xs" data-testid="webhook-url" />
          <Button variant="outline" onClick={() => copy(webhookUrl)}>
            <Copy />
            {t("common.copy")}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("providers.routes.title")}</CardTitle>
          <CardDescription>{t("providers.routes.description")}</CardDescription>
        </CardHeader>
        <CardContent>
          <Deferred data="provider" fallback={<DataTable columns={routeColumns} rowKey={(row) => row.id} skeletonRows={2} />}>
            <DataTable columns={routeColumns} rows={provider?.routes} rowKey={(row) => row.id} />
          </Deferred>
        </CardContent>
      </Card>

      {provider && can("providers.manage") && (
        <ProviderFormDialog open={editing} onOpenChange={setEditing} provider={provider} />
      )}
    </>
  );
}
