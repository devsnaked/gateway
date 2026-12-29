import { MoreHorizontal, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export interface RowAction {
  label: string;
  icon: LucideIcon;
  onSelect: () => void;
  /** Vermelho e separado das demais ações. */
  destructive?: boolean;
  /** Pede confirmação (AlertDialog) antes de executar. */
  confirm?: { title: string; description: string; confirmLabel: string };
  /** `false` esconde a ação (permissão ou estado da linha). */
  visible?: boolean;
}

/**
 * Ações de uma linha num menu ⋯. Sem ação visível não desenha nada. A
 * confirmação abre fora do menu (o menu fecha antes do diálogo).
 */
export function RowActions({ label, actions, testId }: { label: string; actions: RowAction[]; testId?: string }) {
  const { t } = useTranslation();
  const [pending, setPending] = useState<RowAction | null>(null);
  const visible = actions.filter((action) => action.visible !== false);
  if (visible.length === 0) return null;

  const regular = visible.filter((action) => !action.destructive);
  const destructive = visible.filter((action) => action.destructive);

  const item = (action: RowAction) => (
    <DropdownMenuItem
      key={action.label}
      variant={action.destructive ? "destructive" : "default"}
      onSelect={() => (action.confirm ? setPending(action) : action.onSelect())}
    >
      <action.icon />
      {action.label}
    </DropdownMenuItem>
  );

  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={label} data-testid={testId}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-44">
          {regular.map(item)}
          {regular.length > 0 && destructive.length > 0 && <DropdownMenuSeparator />}
          {destructive.map(item)}
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={pending !== null} onOpenChange={(open) => !open && setPending(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{pending?.confirm?.title}</AlertDialogTitle>
            <AlertDialogDescription>{pending?.confirm?.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              variant={pending?.destructive ? "destructive" : "default"}
              onClick={() => {
                pending?.onSelect();
                setPending(null);
              }}
            >
              {pending?.confirm?.confirmLabel}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
