import { usePage } from "@inertiajs/react";
import { useEffect } from "react";

import i18n from "@/i18n";

/** Mantém o i18next no idioma que o backend devolveu nas props da página. */
export function useLocaleSync() {
  const { locale } = usePage().props;

  useEffect(() => {
    if (i18n.language !== locale) void i18n.changeLanguage(locale);
    document.documentElement.lang = locale;
  }, [locale]);
}
