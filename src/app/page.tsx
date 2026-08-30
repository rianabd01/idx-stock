"use client";

import { useCallback, useEffect, useState } from "react";
import { LoginModal } from "@/components/auth/LoginModal";
import { PasswordModal } from "@/components/auth/PasswordModal";
import { AppShell, type NavTabId } from "@/components/layout/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { useThemeMode } from "@/hooks/useThemeMode";
import { HomePage } from "@/modules/homepage";
import { NetworkAnalysisPage } from "@/modules/network-analysis";
import { NewsPage } from "@/modules/news-analysis";

export default function Home() {
  const [activeTab, setActiveTab] = useState<NavTabId>("home");
  const [selectedTickerForNetwork, setSelectedTickerForNetwork] = useState<
    string | null
  >(null);
  const { themeMode, resolvedTheme, setThemeMode } = useThemeMode();
  const {
    user,
    isLoggedIn,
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

  const handleInspectNetworkTicker = useCallback((ticker: string) => {
    setSelectedTickerForNetwork(ticker);
    setActiveTab("network");
  }, []);

  const handleClearSelectedTicker = useCallback(() => {
    setSelectedTickerForNetwork(null);
  }, []);

  // Read initial query params if present (e.g. ?tab=network&node=BBCA)
  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get("tab") as NavTabId | null;
    const nodeParam = params.get("node") || params.get("ticker");

    if (
      tabParam &&
      (tabParam === "home" || tabParam === "news" || tabParam === "network")
    ) {
      setActiveTab(tabParam);
    }
    if (nodeParam) {
      setSelectedTickerForNetwork(nodeParam.trim().toUpperCase());
    }
  }, []);

  return (
    <>
      <AppShell
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        onChangeThemeMode={setThemeMode}
        onClearSelectedTicker={handleClearSelectedTicker}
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
          <HomePage onNavigateTab={setActiveTab} theme={resolvedTheme} />
        )}

        {activeTab === "news" && (
          <NewsPage
            onInspectNetworkTicker={handleInspectNetworkTicker}
            theme={resolvedTheme}
          />
        )}

        {activeTab === "network" && (
          <NetworkAnalysisPage
            initialNodeId={selectedTickerForNetwork}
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
