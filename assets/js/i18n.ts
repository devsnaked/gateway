import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import enAccess from "@/locales/en/access.json";
import enAuth from "@/locales/en/auth.json";
import enCommon from "@/locales/en/common.json";
import enDashboard from "@/locales/en/dashboard.json";
import enDocs from "@/locales/en/docs.json";
import enHome from "@/locales/en/home.json";
import enIntegration from "@/locales/en/integration.json";
import enMerchants from "@/locales/en/merchants.json";
import enPayments from "@/locales/en/payments.json";
import enProviders from "@/locales/en/providers.json";
import ptAccess from "@/locales/pt-BR/access.json";
import ptAuth from "@/locales/pt-BR/auth.json";
import ptCommon from "@/locales/pt-BR/common.json";
import ptDashboard from "@/locales/pt-BR/dashboard.json";
import ptDocs from "@/locales/pt-BR/docs.json";
import ptHome from "@/locales/pt-BR/home.json";
import ptIntegration from "@/locales/pt-BR/integration.json";
import ptMerchants from "@/locales/pt-BR/merchants.json";
import ptPayments from "@/locales/pt-BR/payments.json";
import ptProviders from "@/locales/pt-BR/providers.json";
import type { Locale } from "@/types";

export const locales: Locale[] = ["pt-BR", "en"];

// Um arquivo por área do painel (cada um com sua chave de topo) mesclado num
// único namespace: as telas usam t("area.chave").
const resources = {
  "pt-BR": {
    translation: {
      ...ptCommon,
      ...ptDashboard,
      ...ptDocs,
      ...ptHome,
      ...ptPayments,
      ...ptMerchants,
      ...ptIntegration,
      ...ptProviders,
      ...ptAccess,
      ...ptAuth,
    },
  },
  en: {
    translation: {
      ...enCommon,
      ...enDashboard,
      ...enDocs,
      ...enHome,
      ...enPayments,
      ...enMerchants,
      ...enIntegration,
      ...enProviders,
      ...enAccess,
      ...enAuth,
    },
  },
};

export function setupI18n(locale: Locale) {
  return i18n.use(initReactI18next).init({
    resources,
    lng: locale,
    fallbackLng: "pt-BR",
    interpolation: { escapeValue: false },
  });
}

export default i18n;
