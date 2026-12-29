import { usePage } from "@inertiajs/react";
import type { ReactNode } from "react";

import { AppBreadcrumb } from "@/components/app-breadcrumb";
import { AppSidebar } from "@/components/app-sidebar";
import { CommandMenu } from "@/components/command-menu";
import { FlashToasts } from "@/components/flash-toasts";
import { ThemeToggle } from "@/components/theme-toggle";
import { Separator } from "@/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useLocaleSync } from "@/hooks/use-locale-sync";

/**
 * Layout do painel (persistente entre páginas: a sidebar não remonta). O
 * conteúdo de cada página entra com uma animação curta, reiniciada a cada
 * navegação pela `key` com a URL.
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  const { url } = usePage();
  useLocaleSync();

  return (
    <TooltipProvider delayDuration={300}>
      <SidebarProvider>
        <AppSidebar />
        <SidebarInset>
          <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-background/80 px-4 backdrop-blur">
            <SidebarTrigger className="-ml-1" />
            <Separator orientation="vertical" className="mr-2 data-[orientation=vertical]:h-4" />
            <AppBreadcrumb />
            <div className="ml-auto flex items-center gap-1">
              <CommandMenu />
              <ThemeToggle />
            </div>
          </header>
          <main
            key={url.split("?")[0]}
            className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 p-4 duration-300 animate-in fade-in-0 slide-in-from-bottom-2 md:p-6 lg:p-8"
          >
            {children}
          </main>
        </SidebarInset>
      </SidebarProvider>
      <FlashToasts />
    </TooltipProvider>
  );
}
