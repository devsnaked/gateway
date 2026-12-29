import { Link } from "@inertiajs/react";
import { ArrowLeft, CheckCircle2, Settings2, Zap } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { FlashToasts } from "@/components/flash-toasts";
import { PreferencesMenu } from "@/components/preferences-menu";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useLocaleSync } from "@/hooks/use-locale-sync";

/** Login e telas de acesso: painel da marca à esquerda (desktop) e formulário à direita. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  useLocaleSync();

  return (
    <>
    <div className="grid min-h-svh lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-primary p-10 text-primary-foreground lg:flex lg:flex-col">
        <div
          aria-hidden
          className="absolute inset-0 opacity-20 [background-image:radial-gradient(circle_at_1px_1px,currentColor_1px,transparent_0)] [background-size:24px_24px]"
        />
        <div aria-hidden className="absolute -right-24 -bottom-24 size-96 rounded-full bg-primary-foreground/10 blur-3xl" />
        <Link href="/" className="relative flex items-center gap-2 font-semibold">
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary-foreground text-primary">
            <Zap className="size-4" fill="currentColor" />
          </span>
          Gateway
        </Link>
        <div className="relative mt-auto max-w-md space-y-6 duration-700 animate-in fade-in-0 slide-in-from-bottom-4">
          <h2 className="text-4xl font-semibold tracking-tight text-balance">{t("auth.panelTitle")}</h2>
          <p className="text-lg text-primary-foreground/80">{t("auth.panelSubtitle")}</p>
          <ul className="space-y-3">
            {["point1", "point2", "point3"].map((point) => (
              <li key={point} className="flex items-center gap-3">
                <CheckCircle2 className="size-5 shrink-0" />
                {t(`auth.${point}`)}
              </li>
            ))}
          </ul>
        </div>
      </aside>

      <div className="flex flex-col p-6 md:p-10">
        <div className="flex items-center justify-between">
          <Button variant="ghost" size="sm" asChild>
            <Link href="/">
              <ArrowLeft />
              {t("auth.backHome")}
            </Link>
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="preferences" data-testid="guest-preferences">
                <Settings2 />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-48">
              <PreferencesMenu />
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <div className="flex flex-1 items-center justify-center">
          <div className="w-full max-w-sm duration-500 animate-in fade-in-0 zoom-in-95">{children}</div>
        </div>
      </div>
    </div>
    <FlashToasts />
    </>
  );
}
