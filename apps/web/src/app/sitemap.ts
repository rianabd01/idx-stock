import type { MetadataRoute } from "next";
import { locales } from "@/lib/locales";
import { languageAlternates } from "@/lib/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = [
    languageAlternates("home"),
    languageAlternates("analysis"),
    languageAlternates("ownership"),
    languageAlternates("home", "?tab=news"),
  ];
  return pages.flatMap((languages) =>
    locales.map((locale) => ({
      url: languages[locale],
      alternates: { languages },
    })),
  );
}
