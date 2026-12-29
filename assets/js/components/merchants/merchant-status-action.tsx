import { router } from "@inertiajs/react";
import { Ban, CircleCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { Merchant } from "@/types/merchants";

/** Suspender (cliente ativo) ou ativar (cliente suspenso), com confirmação. */
export function MerchantStatusAction({ merchant }: { merchant: Merchant }) {
  const { t } = useTranslation();
  const action = merchant.status === "active" ? "suspend" : "activate";

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant={action === "suspend" ? "destructive" : "outline"}>
          {action === "suspend" ? <Ban /> : <CircleCheck />}
          {t(`merchants.${action}.action`)}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t(`merchants.${action}.title`)}</AlertDialogTitle>
          <AlertDialogDescription>{t(`merchants.${action}.description`, { name: merchant.name })}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
          <AlertDialogAction
            variant={action === "suspend" ? "destructive" : "default"}
            onClick={() =>
              router.post(
                `/merchants/${merchant.id}/${action}`,
                {},
                {
                  only: ["merchant"],
                  preserveScroll: true,
                  preserveState: true,
                  onSuccess: () =>
                    toast.success(t(action === "suspend" ? "merchants.toast.suspended" : "merchants.toast.activated")),
                },
              )
            }
          >
            {t(`merchants.${action}.action`)}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
