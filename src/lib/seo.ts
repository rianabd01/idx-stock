import type { Metadata } from "next";

export const SITE_NAME = "IDX Stock Watch";
export const SITE_URL = new URL(
  process.env.NEXT_PUBLIC_SITE_URL || "https://idx-stock.rianabd.art",
);
export const SITE_DESCRIPTION =
  "Riset saham Indonesia dengan analisis dampak berita terhadap emiten dan penelusuran struktur kepemilikan saham di Bursa Efek Indonesia.";
export const INDEXABLE_PATHS = [
  "/",
  "/analisis-saham",
  "/kepemilikan-saham",
  "/?tab=news",
];

export function pageMetadata(
  title: string,
  description: string,
  path: string,
): Metadata {
  const url = new URL(path, SITE_URL);
  const brandedTitle = `${title} | ${SITE_NAME}`;
  return {
    title: brandedTitle,
    description,
    alternates: { canonical: url },
    openGraph: {
      title: brandedTitle,
      description,
      url,
      siteName: SITE_NAME,
      locale: "id_ID",
      type: "website",
    },
    twitter: { card: "summary", title: brandedTitle, description },
  };
}
