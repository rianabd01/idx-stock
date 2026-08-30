"use client";

import { ArrowRight, GitFork, Newspaper } from "lucide-react";

interface HomePageProps {
  onNavigateTab: (tab: "news" | "network") => void;
  theme?: "dark" | "light";
}

export function HomePage({ onNavigateTab, theme = "dark" }: HomePageProps) {
  const isDark = theme === "dark";

  const textColor = isDark ? "text-stone-100" : "text-stone-950";
  const subTextColor = isDark ? "text-stone-300" : "text-stone-600";
  const metaTextColor = isDark ? "text-stone-400" : "text-stone-500";
  const dividerColor = isDark ? "border-stone-800/80" : "border-stone-200";

  const primaryBtn = isDark
    ? "bg-stone-100 text-stone-950 hover:bg-stone-200"
    : "bg-stone-950 text-stone-100 hover:bg-stone-800";

  const secondaryBtn = isDark
    ? "border border-stone-800 text-stone-300 hover:border-stone-700 hover:text-stone-100"
    : "border border-stone-300 text-stone-700 hover:border-stone-400 hover:text-stone-950";

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col px-4 sm:px-6 md:px-8 py-6 md:py-8">
      {/* 1. Free Access Announcement Banner */}
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center font-thin text-xs font-semibold tracking-wide`}
        >
          Akses Gratis Penuh Hingga 31 Desember 2026
        </span>
      </div>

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
        keuangan langsung ke analisis dampak emiten, serta
        analisis jejaring kepemilikan saham dan konglomerasi bisnis di
        Bursa Efek Indonesia (BEI).
      </p>

      {/* 4. Action Buttons */}
      <div className="mt-8 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => onNavigateTab("news")}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold transition-colors cursor-pointer ${primaryBtn}`}
        >
          <Newspaper className="h-4 w-4" />
          <span>Mulai Baca Berita</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>

    
      </div>

      {/* 5. Core Pillars Section (Minimalist Editorial Grid) */}
      <div className={`mt-14 pt-10 border-t ${dividerColor}`}>
        <h2
          className={`text-xs font-bold uppercase tracking-wider ${metaTextColor}`}
        >
          Fitur Utama Platform
        </h2>

        <div className="mt-6 grid grid-cols-1 gap-8 md:grid-cols-2">
          {/* Feature 1 */}
          <div className="flex flex-col">
            <h3 className={`text-base font-bold ${textColor}`}>
              Analisis Berita & Dampak
            </h3>
            <p
              className={`mt-2 text-xs md:text-sm leading-relaxed ${subTextColor}`}
            >
              Setiap artikel dianalisa untuk mengidentifikasi perusahaan mana
              saja yang terkena imbas langsung maupun tidak langsung, lengkap
              dengan alasan yang di dapat dari analisa AI.
            </p>
          </div>

          {/* Feature 2 */}
          <div className="flex flex-col">
            <h3 className={`text-base font-bold ${textColor}`}>
              Social Network Kepemilikan Saham
            </h3>
            <p
              className={`mt-2 text-xs md:text-sm leading-relaxed ${subTextColor}`}
            >
              Memvisualisasikan struktur kepemilikan saham dari publikasi resmi
              BEI. Terdapat data investor pengendali, entitas holding, dan
              hubungan antar emiten dalam grafik interaktif.
            </p>
          </div>
        </div>
      </div>

      {/* 6. Info & Transparansi Footer Note */}
      {/* <div
        className={`mt-12 pt-6 border-t ${dividerColor} flex flex-wrap items-center justify-between gap-3 text-xs ${metaTextColor}`}
      >
        <span>
          Data keterbukaan informasi saham IDX & kurasi berita keuangan
          terpercaya.
        </span>
        <span className="font-mono text-[11px]">Gratis s/d 31 Des 2026</span>
      </div> */}
    </div>
  );
}
