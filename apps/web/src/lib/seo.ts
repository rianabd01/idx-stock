import type { Metadata } from "next";
import { messages } from "@/i18n/messages";
import { formatLocales, type Locale, locales, paths } from "./locales";

export const SITE_NAME = "IDX Stock Watch";
export const SITE_URL = new URL(
  process.env.NEXT_PUBLIC_SITE_URL || "https://idx-stock.rianabd.art",
);
export function rootMetadata(locale: Locale): Metadata {
  return {
    metadataBase: SITE_URL,
    title: SITE_NAME,
    description: messages[locale].home.metaDescription,
    applicationName: SITE_NAME,
  };
}

export function languageAlternates(page: keyof typeof paths, query = "") {
  const id = new URL(paths[page].id + query, SITE_URL).href;
  return {
    id,
    en: new URL(paths[page].en + query, SITE_URL).href,
    "x-default": id,
  };
}

export function pageMetadata(
  locale: Locale,
  title: string,
  description: string,
  page: keyof typeof paths,
  query = "",
): Metadata {
  const languages = languageAlternates(page, query);
  const url = languages[locale];
  const brandedTitle = `${title} | ${SITE_NAME}`;
  return {
    title: brandedTitle,
    description,
    alternates: { canonical: url, languages },
    openGraph: {
      title: brandedTitle,
      description,
      url,
      siteName: SITE_NAME,
      locale: formatLocales[locale].replace("-", "_"),
      alternateLocale: locales
        .filter((language) => language !== locale)
        .map((language) => formatLocales[language].replace("-", "_")),
      type: "website",
    },
    twitter: { card: "summary", title: brandedTitle, description },
  };
}
