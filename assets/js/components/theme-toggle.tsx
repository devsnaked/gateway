import { Moon, Sun } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { setTheme } from "@/hooks/use-theme";

/** Botão que alterna direto entre claro e escuro (o ícone mostra o tema para onde vai). */
export function ThemeToggle() {
  const { t } = useTranslation();

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={t("userMenu.toggleTheme")}
      data-testid="theme-toggle"
      onClick={() => setTheme(document.documentElement.classList.contains("dark") ? "light" : "dark")}
    >
      <Moon className="dark:hidden" />
      <Sun className="hidden dark:block" />
    </Button>
  );
}
