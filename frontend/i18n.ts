
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { resources } from "./locales/resources";

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    supportedLngs: ['de', 'en', 'fr', 'it', 'bs', 'no', 'es', 'nl', 'pl', 'pt', 'sv', 'da', 'cs', 'tr', 'ja', 'ko', 'zh-CN', 'uk'],
    // Keep zh-CN intact. Regional variants such as de-AT still resolve via their base language.
    nonExplicitSupportedLngs: false,
    fallbackLng: "de", // Default to German if lang not found
    interpolation: {
      escapeValue: false // React already safes from xss
    },
    detection: {
      order: ['localStorage', 'navigator'],
      caches: ['localStorage']
    }
  });

export default i18n;
