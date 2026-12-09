import type { Metadata } from "next";
import { messages } from "@/i18n/messages";
import type { Locale } from "@/lib/locales";
import { pageMetadata, SITE_NAME, SITE_URL } from "@/lib/seo";
import StockApp from "./StockApp";

export function readTab(tab: string | string[] | undefined) {
  return Array.isArray(tab) ? tab[0] : tab;
}

export function stockMetadata(
  locale: Locale,
  tab: string | undefined,
): Metadata {
  const { home, news, graph } = messages[locale];
  if (tab === "news") {
    return pageMetadata(
      locale,
      news.title,
      news.metaDescription,
      "home",
      "?tab=news",
    );
  }
  if (tab === "network") {
    return {
      title: `${graph.title} | ${SITE_NAME}`,
      description: graph.metaDescription,
      robots: { index: false, follow: true },
    };
  }
  return pageMetadata(locale, home.title, home.metaDescription, "home");
}

export default function StockPage({
  locale,
  tab,
}: {
  locale: Locale;
  tab: string | undefined;
}) {
  const isHomepage = locale === "id" && tab !== "news" && tab !== "network";
  const website = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: new URL("/", SITE_URL).href,
    description: messages.id.home.metaDescription,
    inLanguage: "id-ID",
  };

  return (
    <>
      {isHomepage && (
        <script type="application/ld+json">
          {JSON.stringify(website).replace(/</g, "\\u003c")}
        </script>
      )}
      <StockApp />
    </>
  );
}
