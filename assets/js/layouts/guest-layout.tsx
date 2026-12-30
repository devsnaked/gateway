import type { ReactNode } from "react";

import { FlashToasts } from "@/components/flash-toasts";
import { LanguageMenu } from "@/components/language-menu";
import { ThemeToggle } from "@/components/theme-toggle";
import { useLocaleSync } from "@/hooks/use-locale-sync";

/** Layout de quem não está logado (login, erros sem sessão), com idioma e tema. */
export default function GuestLayout({ children }: { children: ReactNode }) {
  useLocaleSync();

  return (
    <div className="relative flex min-h-svh items-center justify-center bg-muted/40 p-4">
      <div className="absolute top-4 right-4 flex items-center gap-1">
        <LanguageMenu />
        <ThemeToggle />
      </div>
      <div className="w-full max-w-sm duration-300 animate-in fade-in-0 zoom-in-95">{children}</div>
      <FlashToasts />
    </div>
  );
}
