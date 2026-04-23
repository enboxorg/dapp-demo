import { BrowserRouter as Router, Route, Routes } from "react-router-dom";

import PWABadge from "@/PWABadge.tsx";
import { Sidebar, SidebarButton } from "@/layout/Sidebar.tsx";
import { SettingsPage } from "@/pages/settings-page";
import { HomePage } from "@/pages/home-page";
import { AboutPage } from "@/pages/about-page";
import { NotesAndTagsPage } from "@/pages/notes-tags-page";
import { GrantsPage } from "@/pages/grants-page";
import { useMediaQuery } from "@/hooks/use-media-query";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { EnboxProvider } from "@/enbox/EnboxProvider";
import { ErrorBanner } from "@/components/error-banner";
import { RecoveryPhraseModal } from "@/components/recovery-phrase-modal";
import { useEnbox } from "@/enbox";

const AppShell: React.FC = () => {
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const { lastError, dismissError, recoveryPhrase, dismissRecoveryPhrase } = useEnbox();

  return (
    <div className="flex md:min-h-screen">
      {isDesktop && <Sidebar className="min-h-screen fixed w-64" />}
      <div className={`p-4 w-full ${isDesktop ? "ml-64" : ""}`}>
        {!isDesktop && <SidebarButton />}

        {/* Visible connect/sync error banner — VAL-DEMO-013 */}
        {lastError && (
          <ErrorBanner message={lastError} onDismiss={dismissError} />
        )}

        <Routes>
          <Route path="/about" element={<AboutPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/notes-tags" element={<NotesAndTagsPage />} />
          <Route path="/grants" element={<GrantsPage />} />
          <Route path="/" element={<HomePage />} />
        </Routes>
      </div>
      <PWABadge />
      <Toaster />

      {/* First-launch recovery phrase disclosure — VAL-DEMO-003 */}
      {recoveryPhrase && (
        <RecoveryPhraseModal
          recoveryPhrase={recoveryPhrase}
          onAcknowledge={() => dismissRecoveryPhrase?.()}
        />
      )}
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <Router>
      <ThemeProvider defaultTheme="dark" storageKey="vite-ui-theme">
        <EnboxProvider>
          <AppShell />
        </EnboxProvider>
      </ThemeProvider>
    </Router>
  );
};
