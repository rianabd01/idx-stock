"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";

interface HomePageProps {
  onNavigateTab: (tab: "news" | "network") => void;
  theme?: "dark" | "light";
}

export function HomePage({ onNavigateTab, theme = "dark" }: HomePageProps) {
  const isDark = theme === "dark";

  const textColor = isDark ? "text-stone-100" : "text-stone-950";
  const subTextColor = isDark ? "text-stone-300" : "text-stone-600";

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col px-4 sm:px-6 md:px-8 py-6 md:py-8">
      {/* 1. Free Access Announcement Banner */}
      {/* <div className="mb-6 flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center font-thin text-xs font-semibold tracking-wide`}
        >
          Akses Gratis Penuh Hingga 31 Desember 2026
        </span>
      </div> */}

      {/* 2. Hero Headline */}
      <h1
        className={`text-2xl md:text-4xl font-bold tracking-tight leading-tight md:leading-tight ${textColor}`}
      >
        Analisis Saham Indonesia
      </h1>

      {/* 3. Description */}
      <p
        className={`mt-4 text-sm md:text-base leading-relaxed ${subTextColor}`}
      >
        Platform riset independen untuk investor dan analis pasar modal
        Indonesia. Menghubungkan setiap keterbukaan informasi dan berita
        keuangan langsung ke analisis dampak emiten, serta analisis jejaring
        kepemilikan saham dan konglomerasi bisnis di Bursa Efek Indonesia (BEI).
      </p>

      {/* 4. Action Text Link (Centered, No Capsule, Subtle Blur Effect) */}
      <div className="mt-8 flex justify-center items-center w-full">
        <Link
          href="/?tab=news"
          prefetch={false}
          onNavigate={(event) => {
            event.preventDefault();
            onNavigateTab("news");
          }}
          className={`group inline-flex items-center justify-center gap-1.5 py-2 text-sm font-medium tracking-wide transition-all duration-300 cursor-pointer ${
            isDark
              ? "text-stone-400 hover:text-stone-100 drop-shadow-[0_0_8px_rgba(255,255,255,0.1)] hover:drop-shadow-[0_0_14px_rgba(255,255,255,0.45)]"
              : "text-stone-500 hover:text-stone-950 drop-shadow-[0_0_6px_rgba(0,0,0,0.1)] hover:drop-shadow-[0_0_10px_rgba(0,0,0,0.25)]"
          }`}
        >
          <span>Mulai Baca Berita</span>
          <ChevronRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1 text-stone-400 group-hover:text-stone-100" />
        </Link>
      </div>
      <section
        aria-labelledby="panduan-riset"
        className={`mt-10 border-t pt-6 ${isDark ? "border-stone-800" : "border-stone-200"}`}
      >
        <h2 id="panduan-riset" className="text-lg font-bold">
          Panduan riset emiten BEI
        </h2>
        <ul className="mt-4 grid gap-5 sm:grid-cols-2">
          <li>
            <Link
              href="/analisis-saham"
              className="text-sm font-semibold underline-offset-4 hover:underline"
            >
              Cara analisis saham Indonesia
            </Link>
            <p className={`mt-1 text-sm ${subTextColor}`}>
              Gunakan laporan keuangan dan keterbukaan informasi untuk menilai
              dampak berita terhadap emiten.
            </p>
          </li>
          <li>
            <Link
              href="/kepemilikan-saham"
              className="text-sm font-semibold underline-offset-4 hover:underline"
            >
              Cara cek kepemilikan saham emiten
            </Link>
            <p className={`mt-1 text-sm ${subTextColor}`}>
              Baca persentase pemegang saham dan telusuri hubungan kepemilikan
              melalui contoh BBCA.
            </p>
          </li>
        </ul>
      </section>
    </div>
  );
}
