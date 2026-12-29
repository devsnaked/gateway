import { Moon, Sun } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { setTheme } from "@/hooks/use-theme";

/** Alterna entre claro e escuro pelo tema efetivo (o "sistema" vira escolha explícita). */
export function ThemeToggle() {
  const { t } = useTranslation();

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("shell.toggleTheme")}
          data-testid="theme-toggle"
          onClick={() => setTheme(document.documentElement.classList.contains("dark") ? "light" : "dark")}
        >
          <Sun className="scale-100 rotate-0 transition-transform dark:scale-0 dark:-rotate-90" />
          <Moon className="absolute scale-0 rotate-90 transition-transform dark:scale-100 dark:rotate-0" />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{t("shell.toggleTheme")}</TooltipContent>
    </Tooltip>
  );
}
