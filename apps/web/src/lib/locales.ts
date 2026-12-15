export const locales = ["id", "en"] as const;
export type Locale = (typeof locales)[number];

export const languageNames = { id: "Bahasa Indonesia", en: "English" };
export const formatLocales = { id: "id-ID", en: "en-US" };

export const paths = {
  home: { id: "/", en: "/en" },
  analysis: { id: "/analisis-saham", en: "/en/stock-analysis" },
  ownership: { id: "/kepemilikan-saham", en: "/en/share-ownership" },
};

export function alternateLocale(locale: Locale): Locale {
  return locale === "id" ? "en" : "id";
}
