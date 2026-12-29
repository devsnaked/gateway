import { Loader2 } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/*
 * Estrutura padrão dos formulários em Dialog:
 *
 *   <FormDialogContent size="md">
 *     <FormDialogHeader title=… description=… />
 *     <FormDialogForm onSubmit=…>
 *       <FormDialogBody>…campos…</FormDialogBody>
 *       <FormDialogFooter submitLabel=… processing=… />
 *     </FormDialogForm>
 *   </FormDialogContent>
 *
 * O dialog nunca passa da altura da tela: só o corpo rola; cabeçalho e
 * rodapé ficam fixos.
 */

const SIZE = {
  sm: "sm:max-w-md",
  md: "sm:max-w-lg",
  lg: "sm:max-w-2xl",
  xl: "sm:max-w-4xl",
} as const;

export function FormDialogContent({
  size = "md",
  className,
  ...props
}: ComponentProps<typeof DialogContent> & { size?: keyof typeof SIZE }) {
  return (
    <DialogContent
      className={cn("flex max-h-[min(90vh,52rem)] flex-col gap-0 overflow-hidden p-0", SIZE[size], className)}
      {...props}
    />
  );
}

export function FormDialogHeader({ title, description }: { title: string; description?: ReactNode }) {
  return (
    <DialogHeader className="gap-1 border-b px-6 py-4 pr-12 text-left">
      <DialogTitle className="text-base">{title}</DialogTitle>
      {description && <DialogDescription>{description}</DialogDescription>}
    </DialogHeader>
  );
}

export function FormDialogForm({ className, ...props }: ComponentProps<"form">) {
  return <form className={cn("flex min-h-0 flex-1 flex-col", className)} {...props} />;
}

export function FormDialogBody({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5", className)} {...props} />;
}

/** Rodapé fixo: Cancelar + ação principal (`submitLabel`), ou `children` no lugar. */
export function FormDialogFooter({
  submitLabel,
  processing = false,
  destructive = false,
  children,
}: {
  submitLabel?: string;
  processing?: boolean;
  destructive?: boolean;
  children?: ReactNode;
}) {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col-reverse gap-2 border-t bg-muted/40 px-6 py-3 sm:flex-row sm:justify-end">
      {children ?? (
        <>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              {t("common.cancel")}
            </Button>
          </DialogClose>
          <Button type="submit" variant={destructive ? "destructive" : "default"} disabled={processing}>
            {processing && <Loader2 className="animate-spin" />}
            {submitLabel}
          </Button>
        </>
      )}
    </div>
  );
}

/** Seção de um formulário longo: título pequeno, descrição e campos, separada por linha. */
export function FormSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="space-y-4 border-t pt-5 first:border-t-0 first:pt-0">
      <div className="space-y-0.5">
        <h3 className="text-sm font-medium">{title}</h3>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  );
}
