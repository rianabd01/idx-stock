import type { Metadata } from "next";
import { pageMetadata, SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/seo";
import StockApp from "./StockApp";

function readTab(tab: string | string[] | undefined) {
  return Array.isArray(tab) ? tab[0] : tab;
}

export async function generateMetadata({
  searchParams,
}: PageProps<"/">): Promise<Metadata> {
  const tab = readTab((await searchParams).tab);
  if (tab === "news") {
    return pageMetadata(
      "Berita Saham Indonesia dan Dampak Emiten",
      "Baca berita saham Indonesia, telusuri emiten terdampak, dan lihat alasan analisis dampak setiap berita.",
      "/?tab=news",
    );
  }
  if (tab === "network") {
    return {
      title: `Grafik Kepemilikan Saham | ${SITE_NAME}`,
      description:
        "Jelajahi hubungan kepemilikan saham antara investor dan emiten BEI.",
      robots: { index: false, follow: true },
    };
  }
  return pageMetadata("Analisis Saham Indonesia", SITE_DESCRIPTION, "/");
}

export default async function Page({ searchParams }: PageProps<"/">) {
  const tab = readTab((await searchParams).tab);
  const isHomepage = tab !== "news" && tab !== "network";
  const website = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: new URL("/", SITE_URL).href,
    description: SITE_DESCRIPTION,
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
