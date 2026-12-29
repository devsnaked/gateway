import { Deferred, router } from "@inertiajs/react";
import { Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { DataTable, type Column } from "@/components/data-table";
import { AddRouteDialog } from "@/components/merchants/add-route-dialog";
import { RowActions } from "@/components/row-actions";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCan } from "@/hooks/use-can";
import type { MerchantRoute, ProviderOption, RouteMethod } from "@/types/merchants";

const METHODS: RouteMethod[] = ["pix_in", "pix_out"];

// Recarrega só as rotas depois de cada alteração.
const VISIT = { only: ["routes"], preserveScroll: true, preserveState: true };

/** Rotas de processamento do cliente por método (só plataforma). */
export function RoutesSection({
  merchantId,
  routes,
  providers,
}: {
  merchantId: string;
  routes?: MerchantRoute[];
  providers?: ProviderOption[];
}) {
  const { t } = useTranslation();
  const can = useCan();
  const manage = can("routing.manage");

  const columns: Column<MerchantRoute>[] = [
    { key: "priority", header: t("merchants.routes.priority"), className: "w-24", cell: (row) => row.priority },
    {
      key: "provider",
      header: t("merchants.routes.provider"),
      cell: (row) => (
        <span className="flex flex-wrap items-center gap-2">
          {row.provider.name}
          {!row.provider.active && <Badge variant="outline">{t("merchants.routes.providerInactive")}</Badge>}
        </span>
      ),
    },
    {
      key: "environment",
      header: t("merchants.routes.environment"),
      cell: (row) => (
        <Badge variant={row.provider.environment === "production" ? "default" : "secondary"}>
          {t(`merchants.environments.${row.provider.environment}`)}
        </Badge>
      ),
    },
    {
      key: "active",
      header: t("merchants.routes.active"),
      cell: (row) =>
        manage ? (
          <Switch
            checked={row.active}
            aria-label={t("merchants.routes.toggle", { name: row.provider.name })}
            onCheckedChange={(active) =>
              router.patch(
                `/routes/${row.id}`,
                { active },
                { ...VISIT, onSuccess: () => toast.success(t("merchants.routes.toast.updated")) },
              )
            }
          />
        ) : (
          <Badge variant={row.active ? "default" : "outline"}>
            {t(row.active ? "common.active" : "common.inactive")}
          </Badge>
        ),
    },
    ...(manage
      ? [
          {
            key: "actions",
            header: "",
            className: "w-12 text-right",
            cell: (row: MerchantRoute) => (
              <RowActions
                label={t("merchants.routes.actionsFor", { name: row.provider.name })}
                testId={`route-actions-${row.provider.name}`}
                actions={[
                  {
                    label: t("common.delete"),
                    icon: Trash2,
                    destructive: true,
                    confirm: {
                      title: t("merchants.routes.deleteTitle"),
                      description: t("merchants.routes.deleteDescription", {
                        name: row.provider.name,
                        method: t(`merchants.routes.methods.${row.method}`),
                      }),
                      confirmLabel: t("common.delete"),
                    },
                    onSelect: () =>
                      router.delete(`/routes/${row.id}`, {
                        ...VISIT,
                        onSuccess: () => toast.success(t("merchants.routes.toast.deleted")),
                      }),
                  },
                ]}
              />
            ),
          },
        ]
      : []),
  ];

  return (
    <Card data-testid="merchant-routes">
      <CardHeader>
        <CardTitle>{t("merchants.routes.title")}</CardTitle>
        <CardDescription>{t("merchants.routes.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="pix_in">
          <TabsList>
            {METHODS.map((method) => (
              <TabsTrigger key={method} value={method}>
                {t(`merchants.routes.methods.${method}`)}
              </TabsTrigger>
            ))}
          </TabsList>
          {METHODS.map((method) => {
            const methodRoutes = routes?.filter((route) => route.method === method);

            return (
              <TabsContent key={method} value={method} className="space-y-4 pt-2">
                {manage && methodRoutes && providers && (
                  <div className="flex justify-end">
                    <AddRouteDialog
                      merchantId={merchantId}
                      method={method}
                      routes={methodRoutes}
                      providers={providers}
                    />
                  </div>
                )}
                <Deferred data={["routes", "providers"]} fallback={<DataTable columns={columns} rowKey={(row) => row.id} skeletonRows={2} />}>
                  <DataTable columns={columns} rows={methodRoutes} rowKey={(row) => row.id} />
                </Deferred>
              </TabsContent>
            );
          })}
        </Tabs>
      </CardContent>
    </Card>
  );
}
