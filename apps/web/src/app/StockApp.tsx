"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { LoginModal } from "@/components/auth/LoginModal";
import { PasswordModal } from "@/components/auth/PasswordModal";
import { AppShell, type NavTabId } from "@/components/layout/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { useThemeMode } from "@/hooks/useThemeMode";
import { useI18n } from "@/i18n/I18nProvider";
import { alternateLocale, paths } from "@/lib/locales";
import { FinancialsPage } from "@/modules/financials";
import { HomePage } from "@/modules/homepage";
import { NetworkAnalysisPage } from "@/modules/network-analysis";
import { NewsPage } from "@/modules/news-analysis";

export default function StockApp() {
  const { locale } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const query = params.toString();
  const alternate = alternateLocale(locale);
  const languageHref = paths.home[alternate] + (query ? `?${query}` : "");
  const tab = params.get("tab");
  const activeTab =
    tab === "network" || tab === "news"
      ? tab
      : tab === "issuers" || tab === "financials"
        ? "issuers"
        : "home";
  const ticker = params.get("node")?.trim() || params.get("ticker")?.trim();
  const selectedTickerForNetwork =
    activeTab === "network" && ticker ? ticker.toUpperCase() : null;
  const selectedIssuerTicker =
    activeTab === "issuers" && ticker ? ticker.toUpperCase() : null;
  const { themeMode, resolvedTheme, setThemeMode } = useThemeMode();
  const {
    user,
    isLoggedIn,
    isCheckingSession,
    loginWithGoogle,
    loginWithEmailPassword,
    setInitialPassword,
    changePassword,
    isLoadingAuth,
    authError,
    logout,
    isLoginModalOpen,
    openLoginModal,
    closeLoginModal,
    isPasswordModalOpen,
    passwordModalMode,
    openSetPasswordModal,
    openChangePasswordModal,
    closePasswordModal,
  } = useAuth();

  function navigateToTab(tab: NavTabId, ticker?: string) {
    const url = new URL(window.location.href);
    url.searchParams.set("tab", tab);
    if (tab !== "network" || ticker) {
      url.searchParams.delete("node");
    }
    if (tab !== "issuers" || ticker) {
      url.searchParams.delete("ticker");
    }
    if (tab !== "issuers" || !ticker) {
      url.searchParams.delete("ticker");
    }
    if (tab === "network" && ticker) {
      url.searchParams.set("node", ticker);
    }
    if (tab === "issuers" && ticker) {
      url.searchParams.set("ticker", ticker);
    }
    if (url.href !== window.location.href) {
      router.push(`${url.pathname}${url.search}${url.hash}`, { scroll: false });
    }
  }

  return (
    <>
      <AppShell
        activeTab={activeTab}
        isCheckingSession={isCheckingSession}
        languageHref={languageHref}
        onChangeTab={navigateToTab}
        onChangeThemeMode={setThemeMode}
        onLogout={logout}
        onOpenChangePassword={openChangePasswordModal}
        onOpenLogin={openLoginModal}
        onOpenSetPassword={openSetPasswordModal}
        selectedTickerForNetwork={selectedTickerForNetwork}
        theme={resolvedTheme}
        themeMode={themeMode}
        user={user}
      >
        {activeTab === "home" && (
          <HomePage onNavigateTab={navigateToTab} theme={resolvedTheme} />
        )}

        {activeTab === "news" && (
          <NewsPage
            onInspectNetworkTicker={(ticker) =>
              navigateToTab("network", ticker)
            }
            theme={resolvedTheme}
          />
        )}

        {activeTab === "issuers" && (
          <FinancialsPage
            selectedTicker={selectedIssuerTicker}
            onSelectTicker={(nextTicker) =>
              navigateToTab("issuers", nextTicker ?? undefined)
            }
            theme={resolvedTheme}
          />
        )}

        {activeTab === "network" && (
          <NetworkAnalysisPage
            initialNodeId={selectedTickerForNetwork}
            isCheckingSession={isCheckingSession}
            isLoggedIn={isLoggedIn}
            onOpenLogin={openLoginModal}
            theme={resolvedTheme}
            userToken={user?.token}
          />
        )}
      </AppShell>

      <LoginModal
        authError={authError}
        isLoadingAuth={isLoadingAuth}
        isOpen={isLoginModalOpen}
        onClose={closeLoginModal}
        onLoginWithEmailPassword={loginWithEmailPassword}
        onLoginWithGoogle={loginWithGoogle}
        theme={resolvedTheme}
      />

      <PasswordModal
        isOpen={isPasswordModalOpen}
        mode={passwordModalMode}
        onChangePassword={changePassword}
        onClose={closePasswordModal}
        onSetPassword={setInitialPassword}
        theme={resolvedTheme}
        userEmail={user?.email}
      />
    </>
  );
}
