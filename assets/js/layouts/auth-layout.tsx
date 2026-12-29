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

/** Login e telas de acesso: marca no topo, formulário centrado, rodapé discreto. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  useLocaleSync();

  return (
    <>
      <div className="flex min-h-svh flex-col bg-muted/40">
        <header className="flex h-14 items-center justify-between px-6">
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
        <main className="flex flex-1 items-start justify-center px-4 pt-[10vh]">
          <div className="w-full max-w-sm rounded-lg border bg-card p-6 duration-300 animate-in fade-in-0">{children}</div>
        </main>
        <footer className="px-6 py-4 text-center text-xs text-muted-foreground">
          <Link href="/" className="hover:text-foreground">
            {t("auth.backHome")}
          </Link>
        </footer>
      </div>
      <FlashToasts />
    </>
  );
}
