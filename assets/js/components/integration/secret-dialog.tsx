import { router } from "@inertiajs/react";
import { Copy, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

/**
 * Mostra o segredo recém-criado (prop `revealedSecret`, enviada pelo backend
 * só na resposta logo após criar/rotacionar). Ao fechar, a prop é apagada da
 * página e do histórico: voltar no navegador não exibe o segredo de novo.
 */
export function SecretDialog({
  secret,
  title,
  description,
  warning,
}: {
  secret?: string | null;
  title: string;
  description: string;
  warning: string;
}) {
  const { t } = useTranslation();
  // Mantém o valor durante a animação de fechamento.
  const [shown, setShown] = useState(secret ?? "");

  useEffect(() => {
    if (secret) setShown(secret);
  }, [secret]);

  const copy = async () => {
    await navigator.clipboard.writeText(shown);
    toast.success(t("common.copied"));
  };

  return (
    <Dialog
      open={Boolean(secret)}
      onOpenChange={(open) => {
        if (!open) router.replaceProp("revealedSecret", null);
      }}
    >
      <DialogContent data-testid="secret-dialog">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <Alert variant="destructive">
          <TriangleAlert />
          <AlertDescription>{warning}</AlertDescription>
        </Alert>
        <div className="flex gap-2">
          <Input
            readOnly
            value={shown}
            className="font-mono text-xs"
            aria-label={title}
            data-testid="revealed-secret"
            onFocus={(event) => event.currentTarget.select()}
          />
          <Button variant="outline" onClick={copy}>
            <Copy />
            {t("common.copy")}
          </Button>
        </div>
        <DialogFooter>
          <Button onClick={() => router.replaceProp("revealedSecret", null)}>{t("common.close")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
