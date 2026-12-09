import Link from "next/link";
import type { ReactNode } from "react";
import { SITE_NAME } from "@/lib/seo";

export default function GuidesLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="border-b border-border">
        <nav
          aria-label="Navigasi riset"
          className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-4 text-xs sm:px-6 md:px-8"
        >
          <Link href="/" className="font-bold hover:underline">
            {SITE_NAME}
          </Link>
          <div className="flex items-center gap-4 text-muted-foreground">
            <Link href="/?tab=news" className="hover:underline">
              Berita &amp; Dampak
            </Link>
            <Link href="/?tab=network" className="hover:underline">
              Grafik Kepemilikan
            </Link>
          </div>
        </nav>
      </header>
      <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 md:px-8 md:py-12">
        <article className="max-w-[70ch] space-y-8 text-sm leading-relaxed text-foreground md:text-base [&_a]:underline [&_a]:underline-offset-4 [&_h2]:text-lg [&_h2]:font-bold [&_section]:space-y-3">
          {children}
        </article>
      </main>
    </>
  );
}
