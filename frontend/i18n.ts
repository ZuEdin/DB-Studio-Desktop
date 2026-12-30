import i18n, { type BackendModule } from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { coreResources } from "./locales/coreResources";
import { isLazyLocale, loadGeneratedLocaleBundle } from "./locales/lazyGeneratedLocales";

const lazyLocaleBackend: BackendModule = {
  type: "backend",
  init() {
    // No external configuration needed
  },
  read(language, _namespace, callback) {
    if (!isLazyLocale(language)) {
      callback(null, {});
      return;
    }
    loadGeneratedLocaleBundle(language)
      .then((bundle) => callback(null, bundle))
      .catch((err) => callback(err, null));
  },
};

i18n
  .use(LanguageDetector)
  .use(lazyLocaleBackend)
  .use(initReactI18next)
  .init({
    resources: coreResources,
    partialBundledLanguages: true,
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
