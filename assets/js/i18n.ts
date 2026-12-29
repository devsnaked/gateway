import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import en from "@/locales/en.json";
import ptBR from "@/locales/pt-BR.json";
import type { Locale } from "@/types";

export const locales: Locale[] = ["pt-BR", "en"];

export function setupI18n(locale: Locale) {
  return i18n.use(initReactI18next).init({
    resources: { "pt-BR": { translation: ptBR }, en: { translation: en } },
    lng: locale,
    fallbackLng: "pt-BR",
    interpolation: { escapeValue: false },
  });
}

export default i18n;
