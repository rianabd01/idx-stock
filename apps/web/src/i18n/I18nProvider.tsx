"use client";

import { createContext, type ReactNode, useContext } from "react";
import type { Locale } from "@/lib/locales";
import { messages } from "./messages";

const LocaleContext = createContext<Locale>("id");

export function I18nProvider({
  locale,
  children,
}: {
  locale: Locale;
  children: ReactNode;
}) {
  return (
    <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>
  );
}

export function useI18n() {
  const locale = useContext(LocaleContext);
  return { locale, m: messages[locale] };
}
