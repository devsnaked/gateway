import { router } from "@inertiajs/react";

import type { Locale } from "@/types";

/**
 * Salva o idioma na sessão (o backend também passa a traduzir as mensagens
 * dele) e recarrega a página atual com as props no novo idioma.
 */
export function changeLocale(locale: Locale) {
  router.put("/locale", { locale }, { preserveScroll: true, preserveState: true });
}
