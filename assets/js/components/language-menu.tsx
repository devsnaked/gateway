import { usePage } from "@inertiajs/react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { locales } from "@/i18n";
import { changeLocale } from "@/lib/locale";
import type { Locale } from "@/types";

/**
 * Bandeira do idioma em SVG (o Windows não desenha emoji de bandeira). As cores são as oficiais das bandeiras, não
 * tokens do tema.
 */
function Flag({ locale, className }: { locale: Locale; className?: string }) {
  if (locale === "pt-BR") {
    return (
      <svg viewBox="0 0 20 14" aria-hidden className={className}>
        <rect width="20" height="14" rx="1.5" fill="#009c3b" />
        <path d="M10 2 18 7 10 12 2 7Z" fill="#ffdf00" />
        <circle cx="10" cy="7" r="3" fill="#002776" />
        <path d="M7.1 6.3c2-.5 4.2-.2 5.8.9" stroke="#fff" strokeWidth=".55" fill="none" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 20 14" aria-hidden className={className}>
      <clipPath id="flag-us">
        <rect width="20" height="14" rx="1.5" />
      </clipPath>
      <g clipPath="url(#flag-us)">
        <rect width="20" height="14" fill="#fff" />
        {[0, 2, 4, 6, 8, 10, 12].map((i) => (
          <rect key={i} y={(i * 14) / 13} width="20" height={14 / 13} fill="#b22234" />
        ))}
        <rect width="8.5" height={(7 * 14) / 13} fill="#3c3b6e" />
      </g>
    </svg>
  );
}

/** Botão com a bandeira do idioma atual que abre a lista de idiomas. */
export function LanguageMenu() {
  const { t } = useTranslation();
  const { locale } = usePage().props;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={t("userMenu.language")} data-testid="language-menu">
          <Flag locale={locale} className="h-3.5 w-5 rounded-[2px] shadow-sm" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-48">
        <DropdownMenuRadioGroup value={locale} onValueChange={(value) => changeLocale(value as Locale)}>
          {locales.map((item) => (
            <DropdownMenuRadioItem key={item} value={item} className="gap-2.5">
              <Flag locale={item} className="h-3.5 w-5 rounded-[2px] shadow-sm" />
              {t(`languages.${item}`)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
