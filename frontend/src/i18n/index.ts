import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "../locales/en.json";
import es from "../locales/es.json";

// ─────────────────────────────────────────────────────────────────────────────
// I18N · init i18next
// ─────────────────────────────────────────────────────────────────────────────

void i18n.use(initReactI18next).init({
  resources: {
    es: { translation: es },
    en: { translation: en },
  },
  lng: "es",
  fallbackLng: "es",
  interpolation: { escapeValue: false },
});

// Sincroniza <html lang="…"> con el idioma actual para lectores de pantalla.
if (typeof document !== "undefined") {
  const applyLang = (lng: string) => {
    const base = (lng || "es").split("-")[0];
    document.documentElement.setAttribute("lang", base);
  };
  applyLang(i18n.language);
  i18n.on("languageChanged", applyLang);
}

export default i18n;
