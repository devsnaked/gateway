import i18n from "@/i18n";

/** Centavos → moeda no idioma atual (ex.: R$ 25,90). */
export function formatMoney(cents: number | null | undefined) {
  if (cents == null) return "—";
  return new Intl.NumberFormat(i18n.language, { style: "currency", currency: "BRL" }).format(cents / 100);
}

/** Data e hora curtas no idioma atual. */
export function formatDateTime(value: string | null | undefined) {
  if (!value) return "—";
  return new Intl.DateTimeFormat(i18n.language, { dateStyle: "short", timeStyle: "short" }).format(new Date(value));
}
