import { usePage } from "@inertiajs/react";
import { Languages, Monitor, Moon, Sun } from "lucide-react";
import { useTranslation } from "react-i18next";

import {
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu";
import { setTheme, useTheme, type Theme } from "@/hooks/use-theme";
import { locales } from "@/i18n";
import { changeLocale } from "@/lib/locale";
import type { Locale } from "@/types";

const THEME_ICONS = { light: Sun, dark: Moon, system: Monitor } as const;

/** Submenus de idioma e tema, para dentro de um DropdownMenuContent. */
export function PreferencesMenu() {
  const { t } = useTranslation();
  const { locale } = usePage().props;
  const theme = useTheme();
  const ThemeIcon = THEME_ICONS[theme];

  return (
    <>
      <DropdownMenuSub>
        <DropdownMenuSubTrigger data-testid="language-menu">
          <Languages />
          {t("userMenu.language")}
        </DropdownMenuSubTrigger>
        <DropdownMenuPortal>
          <DropdownMenuSubContent>
            <DropdownMenuRadioGroup value={locale} onValueChange={(value) => changeLocale(value as Locale)}>
              {locales.map((item) => (
                <DropdownMenuRadioItem key={item} value={item}>
                  {t(`languages.${item}`)}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuPortal>
      </DropdownMenuSub>
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>
          <ThemeIcon />
          {t("userMenu.theme")}
        </DropdownMenuSubTrigger>
        <DropdownMenuPortal>
          <DropdownMenuSubContent>
            <DropdownMenuRadioGroup value={theme} onValueChange={(value) => setTheme(value as Theme)}>
              {(["light", "dark", "system"] as const).map((item) => (
                <DropdownMenuRadioItem key={item} value={item}>
                  {t(`userMenu.${item}`)}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuPortal>
      </DropdownMenuSub>
    </>
  );
}
