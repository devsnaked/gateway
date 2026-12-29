import { Settings2 } from "lucide-react";
import type { ReactNode } from "react";

import { FlashToasts } from "@/components/flash-toasts";
import { PreferencesMenu } from "@/components/preferences-menu";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useLocaleSync } from "@/hooks/use-locale-sync";

/** Layout de quem não está logado (login, erros sem sessão), com idioma e tema. */
export default function GuestLayout({ children }: { children: ReactNode }) {
  useLocaleSync();

  return (
    <div className="relative flex min-h-svh items-center justify-center bg-muted/40 p-4">
      <div className="absolute top-4 right-4">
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
      <div className="w-full max-w-sm duration-300 animate-in fade-in-0 zoom-in-95">{children}</div>
      <FlashToasts />
    </div>
  );
}
