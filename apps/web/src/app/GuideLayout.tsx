import Link from "next/link";
import type { ReactNode } from "react";
import { messages } from "@/i18n/messages";
import {
  alternateLocale,
  type Locale,
  languageNames,
  paths,
} from "@/lib/locales";
import { SITE_NAME } from "@/lib/seo";

export default function GuideLayout({
  children,
  locale,
  guide,
}: {
  children: ReactNode;
  locale: Locale;
  guide: "analysis" | "ownership";
}) {
  const { shell } = messages[locale];
  const alternate = alternateLocale(locale);
  return (
    <>
      <header className="border-b border-border">
        <nav
          aria-label={shell.researchNavigation}
          className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-4 text-xs sm:px-6 md:px-8"
        >
          <Link href={paths.home[locale]} className="font-bold hover:underline">
            {SITE_NAME}
          </Link>
          <div className="flex flex-wrap items-center gap-4 text-muted-foreground">
            <Link
              href={`${paths.home[locale]}?tab=news`}
              className="hover:underline"
            >
              {shell.news}
            </Link>
            <Link
              href={`${paths.home[locale]}?tab=network`}
              className="hover:underline"
            >
              {shell.ownershipGraph}
            </Link>
            <a
              href={paths[guide][alternate]}
              hrefLang={alternate}
              lang={alternate}
              className="hover:underline"
            >
              {languageNames[alternate]}
            </a>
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
