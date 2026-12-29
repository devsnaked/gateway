import { Deferred, Link, usePage } from "@inertiajs/react";
import { ArrowLeft, Pencil } from "lucide-react";
import { useTranslation } from "react-i18next";

import { DetailList } from "@/components/detail-list";
import { formatDocument } from "@/components/merchants/format";
import { MerchantFormDialog } from "@/components/merchants/merchant-form-dialog";
import { MerchantStatusAction } from "@/components/merchants/merchant-status-action";
import { RoutesSection } from "@/components/merchants/routes-section";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useCan } from "@/hooks/use-can";
import { formatDateTime } from "@/lib/format";
import type { Merchant, MerchantRoute, ProviderOption } from "@/types/merchants";

interface Props {
  id: string;
  merchant?: Merchant;
  routes?: MerchantRoute[];
  providers?: ProviderOption[];
}

export default function MerchantShow({ id, merchant, routes, providers }: Props) {
  const { t } = useTranslation();
  const can = useCan();
  // Lista de clientes só existe para a plataforma (cliente é levado direto ao detalhe).
  const platform = usePage().props.auth.scope === "platform";

  return (
    <>
      <PageHeader
        title={merchant?.name ?? t("merchants.show")}
        actions={
          <>
            {platform && (
              <Button variant="outline" asChild>
                <Link href="/merchants">
                  <ArrowLeft />
                  {t("common.back")}
                </Link>
              </Button>
            )}
            {merchant && can("merchants.manage") && (
              <>
                <MerchantFormDialog
                  key={merchant.updatedAt}
                  merchant={merchant}
                  trigger={
                    <Button variant="outline">
                      <Pencil />
                      {t("common.edit")}
                    </Button>
                  }
                />
                <MerchantStatusAction merchant={merchant} />
              </>
            )}
          </>
        }
      />
      <Card>
        <CardHeader>
          <CardTitle>{t("common.details")}</CardTitle>
        </CardHeader>
        <CardContent>
          <Deferred data="merchant" fallback={<DetailList />}>
            <DetailList
              items={
                merchant && [
                  [t("merchants.fields.name"), merchant.name],
                  [t("merchants.fields.document"), formatDocument(merchant.document)],
                  [t("merchants.fields.email"), merchant.email],
                  [t("common.status"), <StatusBadge status={merchant.status} />],
                  [t("common.createdAt"), formatDateTime(merchant.createdAt)],
                  [t("merchants.fields.id"), merchant.id],
                ]
              }
            />
          </Deferred>
        </CardContent>
      </Card>
      {(can("providers.read") || can("routing.manage")) && (
        <RoutesSection merchantId={id} routes={routes} providers={providers} />
      )}
    </>
  );
}
