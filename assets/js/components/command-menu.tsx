import { router, usePage } from "@inertiajs/react";
import { Home, Languages, LogOut, Moon, Search, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { useCan } from "@/hooks/use-can";
import { setTheme } from "@/hooks/use-theme";
import { changeLocale } from "@/lib/locale";
import { NAV } from "@/lib/navigation";

/** Busca rápida (Ctrl/⌘+K): páginas permitidas ao usuário e ações comuns. */
export function CommandMenu() {
  const { t } = useTranslation();
  const can = useCan();
  const { locale } = usePage().props;
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen((current) => !current);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const run = (action: () => void) => {
    setOpen(false);
    action();
  };

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="h-9 w-9 justify-start gap-2 px-0 text-muted-foreground sm:w-56 sm:px-3"
        onClick={() => setOpen(true)}
        data-testid="command-menu-trigger"
      >
        <Search className="mx-auto sm:mx-0" />
        <span className="hidden flex-1 text-left sm:inline">{t("shell.search")}</span>
        <KbdGroup className="hidden sm:inline-flex">
          <Kbd>Ctrl</Kbd>
          <Kbd>K</Kbd>
        </KbdGroup>
      </Button>
      <CommandDialog open={open} onOpenChange={setOpen} title={t("shell.search")} description={t("shell.searchPlaceholder")}>
        <CommandInput placeholder={t("shell.searchPlaceholder")} />
        <CommandList>
          <CommandEmpty>{t("shell.noMatches")}</CommandEmpty>
          {NAV.map(({ group, items }) => {
            const visible = items.filter((item) => !item.permission || can(item.permission));
            if (visible.length === 0) return null;
            return (
              <CommandGroup key={group} heading={t(group)}>
                {visible.map((item) => (
                  <CommandItem key={item.href} value={`${t(group)} ${t(item.label)}`} onSelect={() => run(() => router.visit(item.href))}>
                    <item.icon />
                    {t(item.label)}
                  </CommandItem>
                ))}
              </CommandGroup>
            );
          })}
          <CommandSeparator />
          <CommandGroup heading={t("shell.actions")}>
            <CommandItem onSelect={() => run(() => setTheme("light"))}>
              <Sun />
              {t("shell.themeLight")}
            </CommandItem>
            <CommandItem onSelect={() => run(() => setTheme("dark"))}>
              <Moon />
              {t("shell.themeDark")}
            </CommandItem>
            <CommandItem onSelect={() => run(() => changeLocale(locale === "en" ? "pt-BR" : "en"))}>
              <Languages />
              {t("shell.switchLanguage")}
            </CommandItem>
            <CommandItem onSelect={() => run(() => router.visit("/"))}>
              <Home />
              {t("shell.home")}
            </CommandItem>
            <CommandItem onSelect={() => run(() => router.delete("/logout"))}>
              <LogOut />
              {t("shell.logout")}
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </>
  );
}
