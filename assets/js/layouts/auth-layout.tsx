import { Link } from "@inertiajs/react";
import { Settings2 } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { BrandLogo } from "@/components/brand-logo";
import { FlashToasts } from "@/components/flash-toasts";
import { PreferencesMenu } from "@/components/preferences-menu";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useLocaleSync } from "@/hooks/use-locale-sync";

/**
 * Telas de acesso (login, recuperação de senha): formulário à esquerda e, no
 * desktop, a imagem do painel sobre a cor da marca à direita.
 */
export default function AuthLayout({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  useLocaleSync();

  return (
    <>
      <div className="grid min-h-svh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="flex flex-col px-6 py-6 sm:px-10">
          <header className="flex items-center justify-between">
            <Link href="/">
              <BrandLogo />
            </Link>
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
          </header>
          <main className="flex flex-1 items-center justify-center py-10">
            <div className="w-full max-w-sm duration-300 animate-in fade-in-0">{children}</div>
          </main>
          <footer className="text-xs text-muted-foreground">
            <Link href="/" className="hover:text-foreground">
              {t("auth.backHome")}
            </Link>
          </footer>
        </div>

        <aside className="relative hidden overflow-hidden bg-primary lg:block" aria-hidden>
          <div className="absolute inset-x-12 top-16 space-y-3 text-primary-foreground">
            <p className="max-w-md text-3xl font-semibold tracking-tight text-balance">{t("auth.showcaseTitle")}</p>
            <p className="max-w-md text-sm text-primary-foreground/75">{t("auth.showcaseSubtitle")}</p>
          </div>
          <div className="absolute top-60 left-12 w-[1100px] overflow-hidden rounded-xl border border-white/15 shadow-2xl shadow-black/30">
            <img src="/images/dashboard-light.jpg" alt="" className="block w-full dark:hidden" />
            <img src="/images/dashboard-dark.jpg" alt="" className="hidden w-full dark:block" />
          </div>
        </aside>
      </div>
      <FlashToasts />
    </>
  );
}
