import { Deferred, router, usePage } from "@inertiajs/react";
import { KeyRound, Pencil, Plus, RotateCw, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { CursorPagination } from "@/components/cursor-pagination";
import { DataTable, type Column } from "@/components/data-table";
import { MerchantFilter } from "@/components/integration/merchant-filter";
import { SecretDialog } from "@/components/integration/secret-dialog";
import { SignatureHelp } from "@/components/integration/signature-help";
import { WebhookFormDialog } from "@/components/integration/webhook-form-dialog";
import { PageHeader } from "@/components/page-header";
import { SearchInput } from "@/components/search-input";
import { RowActions } from "@/components/row-actions";
import { StatusBadge } from "@/components/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCan } from "@/hooks/use-can";
import { formatDateTime } from "@/lib/format";
import type { Page } from "@/types";
import type { WebhookDelivery, WebhookEndpoint } from "@/types/integration";
import type { Ref } from "@/types/payments";

interface Props {
  revealedSecret: string | null;
  eventsCatalog: string[];
  filters: Record<string, string | undefined>;
  merchants?: Ref[];
  endpoints?: WebhookEndpoint[];
  deliveries?: Page<WebhookDelivery>;
}

// Ações de linha: sucesso vira toast; erro do backend (`errors.base`) também.
const notify = (message: string) => ({
  preserveScroll: true,
  onSuccess: () => toast.success(message),
  onError: (errors: Record<string, string>) => toast.error(Object.values(errors)[0]),
});

export default function WebhooksIndex({
  revealedSecret,
  eventsCatalog,
  filters,
  merchants,
  endpoints,
  deliveries,
}: Props) {
  const { t } = useTranslation();
  const can = useCan();
  const platform = usePage().props.auth.scope === "platform";
  const canManage = can("webhooks.manage");
  // `form.key` recria o formulário a cada abertura (limpa dados e erros).
  const [form, setForm] = useState<{ open: boolean; key: number; endpoint?: WebhookEndpoint }>({
    open: false,
    key: 0,
  });

  const merchantColumn = platform
    ? [{ key: "merchant", header: t("common.merchant"), cell: (row: { merchant: Ref }) => row.merchant.name }]
    : [];

  const endpointColumns: Column<WebhookEndpoint>[] = [
    {
      key: "url",
      header: t("integration.webhooks.fields.url"),
      cell: (row) => (
        <div className="max-w-sm space-y-0.5">
          <div className="truncate font-mono text-xs">{row.url}</div>
          {row.description && <div className="text-xs text-muted-foreground">{row.description}</div>}
        </div>
      ),
    },
    ...merchantColumn,
    {
      key: "events",
      header: t("integration.webhooks.fields.events"),
      cell: (row) =>
        row.events.length === eventsCatalog.length ? (
          <Badge variant="secondary">{t("integration.webhooks.allEvents")}</Badge>
        ) : (
          <div className="flex max-w-xs flex-wrap gap-1">
            {row.events.map((event) => (
              <Badge key={event} variant="secondary">
                {t(`integration.events.${event}`, { defaultValue: event })}
              </Badge>
            ))}
          </div>
        ),
    },
    {
      key: "active",
      header: t("common.status"),
      cell: (row) => (
        <Badge variant={row.active ? "default" : "outline"}>{t(row.active ? "common.active" : "common.inactive")}</Badge>
      ),
    },
    { key: "createdAt", header: t("common.createdAt"), cell: (row) => formatDateTime(row.createdAt) },
    ...(canManage
      ? [
          {
            key: "actions",
            header: "",
            className: "w-12 text-right",
            cell: (row: WebhookEndpoint) => (
              <RowActions
                label={t("integration.webhooks.actionsFor", { url: row.url })}
                testId={`webhook-actions-${row.url}`}
                actions={[
                  {
                    label: t("common.edit"),
                    icon: Pencil,
                    onSelect: () => setForm({ open: true, key: form.key + 1, endpoint: row }),
                  },
                  {
                    label: t("integration.webhooks.rotate.action"),
                    icon: KeyRound,
                    confirm: {
                      title: t("integration.webhooks.rotate.title"),
                      description: t("integration.webhooks.rotate.description"),
                      confirmLabel: t("integration.webhooks.rotate.confirm"),
                    },
                    onSelect: () =>
                      router.post(`/webhooks/${row.id}/rotate`, {}, notify(t("integration.webhooks.rotate.success"))),
                  },
                  {
                    label: t("common.delete"),
                    icon: Trash2,
                    destructive: true,
                    confirm: {
                      title: t("integration.webhooks.delete.title"),
                      description: t("integration.webhooks.delete.description", { url: row.url }),
                      confirmLabel: t("common.delete"),
                    },
                    onSelect: () => router.delete(`/webhooks/${row.id}`, notify(t("integration.webhooks.delete.success"))),
                  },
                ]}
              />
            ),
          },
        ]
      : []),
  ];

  const deliveryColumns: Column<WebhookDelivery>[] = [
    { key: "createdAt", header: t("common.createdAt"), cell: (row) => formatDateTime(row.createdAt) },
    {
      key: "event",
      header: t("integration.webhooks.fields.event"),
      cell: (row) => (
        <div className="space-y-0.5">
          <div>{t(`integration.events.${row.eventType}`, { defaultValue: row.eventType })}</div>
          <div className="max-w-56 truncate font-mono text-xs text-muted-foreground">{row.endpoint.url}</div>
        </div>
      ),
    },
    ...merchantColumn,
    { key: "status", header: t("common.status"), cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: "attempts",
      header: t("integration.webhooks.fields.attempts"),
      className: "text-right",
      cell: (row) => row.attempts,
    },
    {
      key: "response",
      header: t("integration.webhooks.fields.lastError"),
      cell: (row) => (
        <div className="max-w-56 space-y-0.5">
          {row.responseStatus != null && <Badge variant="outline">HTTP {row.responseStatus}</Badge>}
          <div className="truncate text-xs text-muted-foreground" title={row.lastError ?? undefined}>
            {row.lastError ?? "—"}
          </div>
        </div>
      ),
    },
    {
      key: "when",
      header: t("integration.webhooks.fields.deliveredAt"),
      cell: (row) =>
        row.deliveredAt ? (
          formatDateTime(row.deliveredAt)
        ) : row.status === "pending" && row.nextAttemptAt ? (
          <span className="text-muted-foreground">
            {t("integration.webhooks.fields.nextAttemptAt")}: {formatDateTime(row.nextAttemptAt)}
          </span>
        ) : (
          "—"
        ),
    },
    ...(canManage
      ? [
          {
            key: "actions",
            header: "",
            className: "w-12 text-right",
            cell: (row: WebhookDelivery) => (
              <RowActions
                label={t("integration.webhooks.deliveryActions")}
                testId={`delivery-actions-${row.id}`}
                actions={[
                  {
                    label: t("integration.webhooks.redeliver.action"),
                    icon: RotateCw,
                    visible: row.status !== "delivered",
                    onSelect: () =>
                      router.post(
                        `/webhook-deliveries/${row.id}/redeliver`,
                        {},
                        notify(t("integration.webhooks.redeliver.success")),
                      ),
                  },
                ]}
              />
            ),
          },
        ]
      : []),
  ];

  return (
    <>
      <PageHeader
        title={t("integration.webhooks.title")}
        description={t("integration.webhooks.description")}
        actions={
          canManage && (
            <Button onClick={() => setForm({ open: true, key: form.key + 1 })}>
              <Plus />
              {t("integration.webhooks.new")}
            </Button>
          )
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput
          value={filters.q}
          only={["endpoints", "deliveries"]}
          placeholder={t("integration.searchWebhooks")}
        />
        <MerchantFilter value={filters.merchantId} merchants={merchants} only={["endpoints", "deliveries"]} />
      </div>
      <Tabs defaultValue="endpoints" className="gap-4">
        <TabsList>
          <TabsTrigger value="endpoints">{t("integration.webhooks.tabs.endpoints")}</TabsTrigger>
          <TabsTrigger value="deliveries">{t("integration.webhooks.tabs.deliveries")}</TabsTrigger>
        </TabsList>
        <TabsContent value="endpoints" className="space-y-4">
          <Deferred data="endpoints" fallback={<DataTable columns={endpointColumns} rowKey={(row) => row.id} />}>
            <DataTable columns={endpointColumns} rows={endpoints} rowKey={(row) => row.id} />
          </Deferred>
          <SignatureHelp />
        </TabsContent>
        <TabsContent value="deliveries" className="space-y-4">
          <Deferred data="deliveries" fallback={<DataTable columns={deliveryColumns} rowKey={(row) => row.id} />}>
            <DataTable columns={deliveryColumns} rows={deliveries?.data} rowKey={(row) => row.id} />
          </Deferred>
          <CursorPagination page={deliveries} prop="deliveries" />
        </TabsContent>
      </Tabs>
      {canManage && (
        <WebhookFormDialog
          key={form.key}
          open={form.open}
          onOpenChange={(open) => setForm({ ...form, open })}
          endpoint={form.endpoint}
          eventsCatalog={eventsCatalog}
          merchants={merchants}
          platform={platform}
        />
      )}
      <SecretDialog
        secret={revealedSecret}
        title={t("integration.webhooks.secret.title")}
        description={t("integration.webhooks.secret.description")}
        warning={t("integration.webhooks.secret.warning")}
      />
    </>
  );
}
